import { NextRequest, NextResponse } from "next/server"
import { Resend } from "resend"

import { requireAdmin } from "@/lib/auth/require-admin"
import {
  CAMPAIGN_SEQUENCE,
  CAMPAIGN_TEMPLATES,
  mergeCampaignTemplate,
} from "@/lib/outreach/campaign-templates"
import { renderOutreachEmail } from "@/lib/outreach/email-render"
import { optOutUrl } from "@/lib/outreach/opt-out"

/**
 * Sends test copies of the founding partner campaign emails to one address,
 * rendered exactly like /api/outreach/send (same From, Reply-To, HTML, logo,
 * opt-out footer and unsubscribe headers), so they can be checked in Gmail
 * and Outlook before a live send.
 *
 * Writes nothing: no CRM row moves, no email is logged, no subject test arm
 * is assigned. Subjects are prefixed "[TEST Day N]" so they can't be mistaken
 * for a real send. Merge fields use sample values.
 */
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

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
    to?: string
    /** "sequence" (default): the 5 emails in the send order. "all": the optional ones too. */
    templates?: "sequence" | "all"
    /** One template id (e.g. "revised_1") instead of a set. */
    only?: string
    companyName?: string
    contactName?: string
  } | null

  const to = body?.to?.trim()
  if (!to || !EMAIL.test(to)) {
    return NextResponse.json({ data: null, error: "A valid 'to' address is required" }, { status: 400 })
  }

  const apiKey = process.env.RESEND_API_KEY
  const from = process.env.OUTREACH_FROM_EMAIL
  if (!apiKey || apiKey.startsWith("your_") || !from) {
    return NextResponse.json(
      { data: null, error: "Email sending is not configured (RESEND_API_KEY, OUTREACH_FROM_EMAIL)." },
      { status: 503 }
    )
  }

  const fromName = process.env.OUTREACH_FROM_NAME?.trim()
  const sender = fromName && !from.includes("<") ? `${fromName} <${from}>` : from
  const sample = {
    company_name: body?.companyName?.trim() || "Sample Auction Co.",
    contact_name: body?.contactName?.trim() || "Rony",
  }
  const templates = body?.only
    ? CAMPAIGN_TEMPLATES.filter((template) => template.id === body.only)
    : body?.templates === "all"
      ? CAMPAIGN_TEMPLATES
      : CAMPAIGN_SEQUENCE
  if (templates.length === 0) {
    return NextResponse.json({ data: null, error: `Unknown template: ${body?.only}` }, { status: 400 })
  }
  const unsubscribeUrl = optOutUrl(to)
  const resend = new Resend(apiKey)

  const results: Array<{ template: string; subject: string; id?: string; error?: string }> = []
  for (const template of templates) {
    const merged = mergeCampaignTemplate(template, sample)
    const label = template.day ? `Day ${template.day}` : "Optional"
    const subject = `[TEST ${label}] ${merged.subject}`
    const rendered = renderOutreachEmail(merged.body, unsubscribeUrl, {
      companyName: sample.company_name,
      campaign: !template.noPartnerLink,
      reason: template.footerReason,
    })

    const { data, error } = await resend.emails.send({
      from: sender,
      to,
      replyTo: process.env.OUTREACH_REPLY_TO || undefined,
      subject,
      text: rendered.text,
      html: rendered.html,
      headers: {
        "List-Unsubscribe": `<${unsubscribeUrl}>`,
        "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
      },
    })
    results.push({ template: template.name, subject, id: data?.id, error: error?.message })
  }

  const failed = results.filter((result) => result.error)
  return NextResponse.json(
    { data: { to, sent: results.length - failed.length, results }, error: failed.length ? `${failed.length} failed` : null },
    { status: failed.length === results.length ? 502 : 200 }
  )
}
