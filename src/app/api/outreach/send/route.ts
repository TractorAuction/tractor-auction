import { NextRequest, NextResponse } from "next/server"
import { Resend } from "resend"

import { requireAdmin } from "@/lib/auth/require-admin"
import {
  CAMPAIGN_SEQUENCE,
  daysUntilNextStep,
  findCampaignTemplate,
  findUnfilledPlaceholder,
  isLastSequenceStep,
  isSequenceStep,
} from "@/lib/outreach/campaign-templates"
import { renderOutreachEmail } from "@/lib/outreach/email-render"
import { getActiveSubjectTestId } from "@/lib/admin/queries"
import { getListingPresence } from "@/lib/outreach/listing-presence"
import { assignArm, findSubjectTest, subjectForArm } from "@/lib/outreach/subject-tests"
import { likeLiteral, normalizeEmail, optOutUrl } from "@/lib/outreach/opt-out"
import { createAdminClient } from "@/lib/supabase/admin"

/**
 * Sends a reviewed draft and advances the contact to "contacted".
 *
 * The subject and body come from the request rather than being regenerated, so
 * what the admin approved in the preview is exactly what goes out.
 */
export async function POST(request: NextRequest) {
  try {
    await requireAdmin()
  } catch (error) {
    return NextResponse.json(
      { data: null, error: error instanceof Error ? error.message : "Unauthorized" },
      { status: 403 }
    )
  }

  const body = (await request.json().catch(() => null)) as {
    contactId?: string
    to?: string
    subject?: string
    body?: string
    followUpDays?: number
    /** campaign-templates.ts id when the email is a founding partner campaign email. */
    templateId?: string
    /** templates.ts stage id when the email is an AI draft. */
    aiStage?: string
    /** Set only after the admin has confirmed a second email to the same address. */
    allowDuplicate?: boolean
    /** Other rows this one email also covers (same inbox); they advance too. */
    alsoContactIds?: string[]
  } | null

  if (!body?.contactId || !body.to || !body.subject || !body.body) {
    return NextResponse.json(
      { data: null, error: "contactId, to, subject and body are required" },
      { status: 400 }
    )
  }

  const apiKey = process.env.RESEND_API_KEY
  const from = process.env.OUTREACH_FROM_EMAIL

  if (!apiKey || apiKey.startsWith("your_") || !from) {
    return NextResponse.json(
      {
        data: null,
        error:
          "Email sending is not configured. Set RESEND_API_KEY and OUTREACH_FROM_EMAIL in .env.local.",
      },
      { status: 503 }
    )
  }

  // A template sent before its [First Name] / [Company Name] was filled in.
  const placeholder = findUnfilledPlaceholder(body.subject, body.body)
  if (placeholder) {
    return NextResponse.json(
      { data: null, error: `Replace ${placeholder} in the email before sending.` },
      { status: 400 }
    )
  }

  // Built before anything else so a missing secret stops the send rather than
  // letting an email go out without its opt-out link.
  let rendered: { text: string; html: string }
  let unsubscribeUrl: string
  try {
    unsubscribeUrl = optOutUrl(body.to)
    rendered = renderOutreachEmail(body.body, unsubscribeUrl)
  } catch (error) {
    return NextResponse.json(
      { data: null, error: error instanceof Error ? error.message : "Opt-out link unavailable" },
      { status: 503 }
    )
  }

  const supabase = createAdminClient()

  // Opted out by address, so it covers every company at a shared inbox. Fails
  // closed: if the check can't run, nothing is sent.
  const { data: optOut, error: optOutError } = await supabase
    .from("outreach_opt_outs")
    .select("opted_out_at, method")
    .eq("email", normalizeEmail(body.to))
    .maybeSingle()

  if (optOutError) {
    console.error("[api/outreach/send] opt-out check", optOutError.message)
    return NextResponse.json(
      {
        data: null,
        error:
          "Couldn't check the opt-out list, so nothing was sent. Has migration 0011_outreach_opt_outs.sql been run?",
      },
      { status: 500 }
    )
  }
  if (optOut) {
    return NextResponse.json(
      {
        data: null,
        error:
          optOut.method === "bounce"
            ? `${body.to} bounced before (the address doesn't exist). Not sent.`
            : optOut.method === "complaint"
              ? `${body.to} marked our email as spam. Not sent.`
              : `${body.to} opted out of outreach email. Not sent.`,
      },
      { status: 409 }
    )
  }

  // Validated so they can be dropped into a PostgREST filter safely.
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
  const alsoIds = (body.alsoContactIds ?? []).filter((id) => UUID.test(id) && id !== body.contactId)
  if (!UUID.test(body.contactId)) {
    return NextResponse.json({ data: null, error: "Invalid contactId" }, { status: 400 })
  }

  const template = body.templateId ? findCampaignTemplate(body.templateId) : undefined
  if (body.templateId && !template) {
    return NextResponse.json({ data: null, error: "Unknown campaign template" }, { status: 400 })
  }

  // Also proves migration 0012 is in before anything is sent: without its
  // columns the campaign couldn't be advanced and the next step would repeat.
  const { data: current, error: currentError } = await supabase
    .from("outreach_contacts")
    .select("status, campaign_last_step, company_name, contact_name, website_url, source_id")
    .eq("id", body.contactId)
    .maybeSingle()

  if (currentError) {
    console.error("[api/outreach/send] contact lookup", currentError.message)
    return NextResponse.json(
      {
        data: null,
        error:
          "Couldn't load the contact, so nothing was sent. Has migration 0012_outreach_sequence.sql been run?",
      },
      { status: 500 }
    )
  }
  if (!current) {
    return NextResponse.json({ data: null, error: "Contact not found" }, { status: 404 })
  }

  // Sending the same campaign step twice is almost always a double click or a
  // stale tab.
  if (template && current.campaign_last_step === template.id) {
    return NextResponse.json(
      { data: null, error: `${template.name} was already sent to this company. Not sent.` },
      { status: 409 }
    )
  }

  // FOMO 1/2 tell them they aren't listed. Checked again at send time; if the
  // check can't run, the email doesn't go.
  if (template?.requiresUnlisted) {
    try {
      const presence = await getListingPresence({
        company_name: current.company_name as string,
        website_url: (current.website_url as string | null) ?? undefined,
        source_id: (current.source_id as string | null) ?? undefined,
      })
      if (presence.listed) {
        return NextResponse.json(
          {
            data: null,
            error: `${current.company_name} has ${presence.count} live listing${presence.count === 1 ? "" : "s"} on the site, so ${template.name} (which says they aren't listed) wasn't sent. Skip this step.`,
          },
          { status: 409 }
        )
      }
    } catch (error) {
      console.error("[api/outreach/send] listing check", error)
      return NextResponse.json(
        { data: null, error: `Couldn't confirm ${current.company_name} isn't listed, so ${template.name} wasn't sent.` },
        { status: 500 }
      )
    }
  }

  // Two CRM rows can share one inbox (Ritchie Bros. owns IronPlanet and both
  // list the same person). A second cold email to someone we just contacted
  // reads as spam, so it needs an explicit confirmation.
  if (!body.allowDuplicate) {
    const since = new Date(Date.now() - 30 * 86_400_000).toISOString()
    const { data: earlier } = await supabase
      .from("outreach_contacts")
      .select("company_name")
      .ilike("contact_email", likeLiteral(normalizeEmail(body.to)))
      .not("id", "in", `(${[body.contactId, ...alsoIds].join(",")})`)
      .gte("outreach_date", since)
      .limit(1)

    if (earlier && earlier.length > 0) {
      return NextResponse.json(
        {
          data: null,
          error: `${body.to} was already emailed for ${earlier[0].company_name} in the last 30 days. Not sent.`,
        },
        { status: 409 }
      )
    }
  }

  // Final render with what's known now: the company for the footer's "why
  // you're getting this" line (left generic when one email covers several
  // companies at a shared inbox) and the campaign extras.
  rendered = renderOutreachEmail(body.body, unsubscribeUrl, {
    companyName: alsoIds.length === 0 ? (current.company_name as string) : undefined,
    campaign: Boolean(template) && !template?.noPartnerLink,
    reason: template?.footerReason,
  })

  const resend = new Resend(apiKey)

  // OUTREACH_FROM_NAME shows a person ("Troy Dunn") instead of a bare address.
  const fromName = process.env.OUTREACH_FROM_NAME?.trim()
  const sender = fromName && !from.includes("<") ? `${fromName} <${from}>` : from

  const { data, error } = await resend.emails.send({
    from: sender,
    to: body.to,
    // tractorauction.com has no mailbox (no MX records), so a reply to the
    // From address bounces. OUTREACH_REPLY_TO points replies at an inbox
    // someone actually reads until the domain has one.
    replyTo: process.env.OUTREACH_REPLY_TO || undefined,
    subject: body.subject,
    text: rendered.text,
    html: rendered.html,
    // The mail client's own unsubscribe button (RFC 8058 one-click).
    headers: {
      "List-Unsubscribe": `<${unsubscribeUrl}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
  })

  if (error) {
    console.error("[api/outreach/send]", error)
    return NextResponse.json({ data: null, error: error.message }, { status: 502 })
  }

  // Everything below runs only once the email has actually gone out.
  const now = new Date()

  // Other rows this email covers: only ones that really share this inbox, so
  // the field can't be used to advance arbitrary companies.
  let targetIds = [body.contactId]
  if (alsoIds.length > 0) {
    const { data: shared } = await supabase
      .from("outreach_contacts")
      .select("id")
      .in("id", alsoIds)
      .ilike("contact_email", likeLiteral(normalizeEmail(body.to)))
    targetIds = [body.contactId, ...(shared ?? []).map((row) => row.id as string)]
  }

  // Campaign steps follow the campaign's own gaps; the client's value is ignored.
  const followUpDays = template ? daysUntilNextStep(template) : (body.followUpDays ?? 7)
  const patch: Record<string, unknown> = {
    outreach_date: now.toISOString(),
    follow_up_date: new Date(now.getTime() + followUpDays * 86_400_000).toISOString(),
  }

  if (template && isSequenceStep(template)) {
    patch.campaign_last_step = template.id
    // Sending a step restarts a campaign that was stopped by hand.
    patch.campaign_stopped_at = isLastSequenceStep(template) ? now.toISOString() : null
    patch.campaign_stop_reason = isLastSequenceStep(template) ? "completed" : null
  }

  const failures: string[] = []
  const { error: patchError } = await supabase.from("outreach_contacts").update(patch).in("id", targetIds)
  if (patchError) failures.push(`update: ${patchError.message}`)

  // Status only moves forward. A company that replied, or is mid-integration,
  // stays where it is when we email it again.
  // A company emailed before (an older first email, then the campaign's Day 1)
  // is on its follow-up, not its first contact.
  const isFirstEmail =
    current.status === "pending" &&
    (template?.id === CAMPAIGN_SEQUENCE[0].id || (!template && (body.aiStage ?? "first_contact") === "first_contact"))
  const { error: statusError } = await supabase
    .from("outreach_contacts")
    .update({ status: isFirstEmail ? "contacted" : "follow_up" })
    .in("id", targetIds)
    .in("status", ["pending", "contacted", "follow_up", "no_response"])
  if (statusError) failures.push(`status: ${statusError.message}`)

  // Subject test arm, decided here rather than trusted from the client: the
  // company's assigned arm, or "custom" if the subject was edited.
  let subjectTest: { test: string; arm: string } | null = null
  if (template) {
    const test = findSubjectTest(await getActiveSubjectTestId())
    if (test && test.templateId === template.id) {
      const arm = assignArm(body.contactId, test.id)
      const expected = subjectForArm(test, arm, {
        company_name: current.company_name as string,
        contact_name: (current.contact_name as string | null) ?? undefined,
      })
      subjectTest = { test: test.id, arm: body.subject.trim() === expected ? arm : "custom" }
    }
  }

  const { error: logError } = await supabase.from("outreach_emails").insert(
    targetIds.map((contactId) => ({
      contact_id: contactId,
      to_email: normalizeEmail(body.to!),
      subject: body.subject,
      template_id: template?.id ?? null,
      ai_stage: template ? null : (body.aiStage ?? null),
      resend_id: data?.id ?? null,
      // Only the company it was assigned for; shared-inbox rows ride along untested.
      subject_test: contactId === body.contactId ? (subjectTest?.test ?? null) : null,
      subject_variant: contactId === body.contactId ? (subjectTest?.arm ?? null) : null,
    }))
  )
  if (logError) failures.push(`log: ${logError.message}`)

  // The email is out either way; say so rather than inviting a resend.
  if (failures.length > 0) {
    console.error("[api/outreach/send] post-send bookkeeping", failures)
    return NextResponse.json({
      data: { id: data?.id ?? null, followUpDays },
      error: null,
      warning: "Sent, but the CRM row didn't fully update. Check its status and follow-up date.",
    })
  }

  return NextResponse.json({ data: { id: data?.id ?? null, followUpDays }, error: null })
}
