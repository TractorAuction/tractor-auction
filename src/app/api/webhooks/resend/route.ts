import { NextRequest, NextResponse } from "next/server"
import { Resend } from "resend"

import { likeLiteral, normalizeEmail } from "@/lib/outreach/opt-out"
import { createAdminClient } from "@/lib/supabase/admin"

/**
 * Resend delivery events for outreach email.
 *
 * Handles two events, both of which mean "never email this address again":
 *   - email.bounced with a Permanent bounce (the address doesn't exist)
 *   - email.complained (the recipient marked it as spam)
 * Temporary bounces are ignored; Resend retries those itself. Events for
 * emails that aren't outreach (alerts) are acknowledged and ignored.
 *
 * Set up in Resend → Webhooks: endpoint https://www.tractorauction.com/api/webhooks/resend,
 * events email.bounced and email.complained, then put the signing secret in
 * RESEND_WEBHOOK_SECRET. Every step below is idempotent, so Resend's retries
 * are harmless.
 */
export const dynamic = "force-dynamic"

type Problem = "bounced" | "complained"

export async function POST(request: NextRequest) {
  const secret = process.env.RESEND_WEBHOOK_SECRET
  if (!secret || secret.startsWith("your_")) {
    console.error("[webhooks/resend] RESEND_WEBHOOK_SECRET is not set")
    return NextResponse.json({ data: null, error: "Webhook not configured" }, { status: 503 })
  }

  const payload = await request.text()
  // Resend sends svix-* headers; the standard-webhooks names are accepted too.
  const header = (name: string) =>
    request.headers.get(`svix-${name}`) ?? request.headers.get(`webhook-${name}`) ?? ""

  let event: { type: string; data: Record<string, unknown> }
  try {
    // verify() checks the signature only; the API key isn't used for it, but
    // the client can't be built without one.
    event = new Resend(process.env.RESEND_API_KEY || "re_unused").webhooks.verify({
      payload,
      headers: { id: header("id"), timestamp: header("timestamp"), signature: header("signature") },
      webhookSecret: secret,
    }) as unknown as typeof event
  } catch {
    return NextResponse.json({ data: null, error: "Invalid signature" }, { status: 401 })
  }

  let problem: Problem | null = null
  if (event.type === "email.complained") problem = "complained"
  if (event.type === "email.bounced") {
    const bounce = event.data.bounce as { type?: string } | undefined
    if (bounce?.type?.toLowerCase() === "permanent") problem = "bounced"
  }
  if (!problem) return NextResponse.json({ data: { ignored: event.type }, error: null })

  const emailId = event.data.email_id as string | undefined
  if (!emailId) return NextResponse.json({ data: { ignored: "no email_id" }, error: null })

  const supabase = createAdminClient()

  // Only outreach email is handled: it's logged with its Resend id.
  const { data: sends, error: sendsError } = await supabase
    .from("outreach_emails")
    .select("id, contact_id, to_email")
    .eq("resend_id", emailId)
  if (sendsError) {
    console.error("[webhooks/resend] lookup", sendsError.message)
    // 500 so Resend retries once the database is reachable.
    return NextResponse.json({ data: null, error: "Lookup failed" }, { status: 500 })
  }
  if (!sends || sends.length === 0) {
    return NextResponse.json({ data: { ignored: "not an outreach email" }, error: null })
  }

  const now = new Date().toISOString()
  const addresses = [...new Set(sends.map((send) => normalizeEmail(send.to_email as string)))]
  const failures: string[] = []

  const { error: suppressError } = await supabase.from("outreach_opt_outs").upsert(
    addresses.map((email) => ({ email, method: problem === "bounced" ? "bounce" : "complaint" })),
    { onConflict: "email", ignoreDuplicates: true }
  )
  if (suppressError) failures.push(`suppress: ${suppressError.message}`)

  const { error: emailError } = await supabase
    .from("outreach_emails")
    .update({ problem, problem_at: now })
    .eq("resend_id", emailId)
  if (emailError) failures.push(`email: ${emailError.message}`)

  // Every company at that address, not just the ones this email named.
  for (const address of addresses) {
    const { error } = await supabase
      .from("outreach_contacts")
      .update({ email_problem: problem, email_problem_at: now })
      .ilike("contact_email", likeLiteral(address))
    if (error) failures.push(`contacts: ${error.message}`)
  }

  if (failures.length > 0) {
    console.error("[webhooks/resend]", failures)
    return NextResponse.json({ data: null, error: "Partly failed" }, { status: 500 })
  }

  console.info(`[webhooks/resend] ${problem}: ${addresses.length} address(es) suppressed`)
  return NextResponse.json({ data: { problem, addresses: addresses.length }, error: null })
}
