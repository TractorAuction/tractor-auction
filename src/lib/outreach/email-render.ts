import { SITE_URL } from "@/lib/seo/slug"

/**
 * Wraps an approved outreach email (plain text, exactly as reviewed in the
 * composer) into the text and HTML that actually go out. The wording is never
 * changed; this only adds the logo header and the opt-out footer that every
 * outreach email must carry.
 */

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
}

const BULLET = /^\s*[•\-*]\s+/
/** "→ Click here to become a Founding Partner." links to the partner signup page. */
const CTA_LINE = /^\s*→\s+(.+)$/

function hasCta(text: string): boolean {
  return text.split("\n").some((line) => CTA_LINE.test(line))
}

/** Plain-text version: the URL goes after the label, since nothing is clickable. */
function ctaText(text: string, url: string): string {
  return text
    .split("\n")
    .map((line) => {
      const match = line.match(CTA_LINE)
      return match ? `${match[1].replace(/\.$/, "")}: ${url}` : line
    })
    .join("\n")
}

function ctaHtml(label: string, url: string): string {
  return `<p style="margin:0 0 16px"><a href="${url}" style="color:#4a6741;font-weight:700;text-decoration:underline">${escapeHtml(label)}</a></p>`
}

/** Blank-line separated paragraphs; a paragraph of "• " lines becomes a list. */
function bodyHtml(text: string, ctaUrl: string): string {
  return text
    .trim()
    // A link line typed (or drafted) straight under another line still gets its own paragraph.
    .split("\n")
    .map((line) => (CTA_LINE.test(line) ? `\n${line}\n` : line))
    .join("\n")
    .split(/\n\s*\n/)
    .filter((block) => block.trim() !== "")
    .map((block) => {
      const lines = block.split("\n")
      const cta = lines.length === 1 ? lines[0].match(CTA_LINE) : null
      if (cta) return ctaHtml(cta[1], ctaUrl)
      if (lines.every((line) => BULLET.test(line))) {
        const items = lines
          .map((line) => `<li style="margin:0 0 4px">${escapeHtml(line.replace(BULLET, ""))}</li>`)
          .join("")
        return `<ul style="margin:0 0 16px;padding-left:22px">${items}</ul>`
      }
      return `<p style="margin:0 0 16px">${lines.map(escapeHtml).join("<br>")}</p>`
    })
    .join("\n")
}

/** CAN-SPAM wants a physical postal address in commercial email. */
function postalAddress(): string | undefined {
  const value = process.env.OUTREACH_POSTAL_ADDRESS?.trim()
  return value && !value.startsWith("your_") ? value : undefined
}

export type RenderOptions = {
  /** Named in the footer's "why you're getting this" line. Omit for a shared-inbox email. */
  companyName?: string
  /** Founding partner campaign: adds the partner link under the signature and the inbox preview text. */
  campaign?: boolean
  /** Why they're getting this, after the company name. Default: "runs public equipment auctions". */
  reason?: string
}

/** Shown in the inbox list next to the subject; hidden in the opened email. */
const CAMPAIGN_PREHEADER = "25 Founding Partner spots: free leads, forever."
const PARTNER_PATH = "/partner"

/**
 * Links the last "TractorAuction.com" in the body (the signature's) to the
 * site. Only the one: a cold email full of links reads as spam.
 */
function linkSignature(html: string): string {
  const at = html.lastIndexOf("TractorAuction.com")
  if (at === -1) return html
  const link = `<a href="${SITE_URL}" style="color:#4a6741;text-decoration:none">TractorAuction.com</a>`
  return html.slice(0, at) + link + html.slice(at + "TractorAuction.com".length)
}

export function renderOutreachEmail(
  body: string,
  optOutUrl: string,
  options: RenderOptions = {}
): { text: string; html: string } {
  const address = postalAddress()
  // One or two words on the right of the header saying what the email is about.
  const headerLabel = options.campaign ? "Founding Partners" : "Partnership"
  const partnerUrl = `${SITE_URL}${PARTNER_PATH}`
  const partnerLabel = `${SITE_URL.replace(/^https?:\/\/(www\.)?/, "")}${PARTNER_PATH}`
  const reason = options.reason ?? "runs public equipment auctions"
  const why = options.companyName
    ? `You're getting this because ${options.companyName} ${reason}.`
    : `You're getting this because your company ${reason}.`

  // The partner link goes under the signature only when the body has no call to action of its own.
  const bodyHasCta = hasCta(body)
  const showPartnerLine = options.campaign && !bodyHasCta

  const text = [
    ctaText(body.trim(), partnerUrl),
    showPartnerLine ? `\nBecome a Founding Partner: ${partnerUrl}` : undefined,
    "",
    "--",
    why,
    "Don't want to hear from TractorAuction.com about partnering? Opt out here:",
    optOutUrl,
    address,
  ]
    .filter((line) => line !== undefined)
    .join("\n")

  const preheader = options.campaign
    ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;font-size:1px;line-height:1px">${CAMPAIGN_PREHEADER}${"&nbsp;&zwnj;".repeat(40)}</div>`
    : ""
  const partnerLine = showPartnerLine
    ? `<p style="margin:0 0 16px;font-size:15px"><a href="${partnerUrl}" style="color:#4a6741;font-weight:600;text-decoration:none">Become a Founding Partner &rarr; ${escapeHtml(partnerLabel)}</a></p>`
    : ""

  const html = `<!doctype html><html><body style="margin:0;padding:0;background:#f3f4f2;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
${preheader}
<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="background:#f3f4f2;padding:24px 12px"><tr><td align="center">
<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:600px;background:#ffffff;border-radius:10px;overflow:hidden">
<tr><td style="padding:16px 24px;border-bottom:1px solid #e5e7eb">
<table role="presentation" cellpadding="0" cellspacing="0" width="100%"><tr>
<td valign="middle"><a href="${SITE_URL}" style="text-decoration:none"><img src="${SITE_URL}/logo-dark.png" alt="TractorAuction.com" width="168" height="84" style="display:block;width:168px;height:84px;border:0"></a></td>
<td valign="middle" align="right" style="color:#4a6741;font-size:12px;line-height:16px;font-weight:600;letter-spacing:1px;text-transform:uppercase">${escapeHtml(headerLabel)}</td>
</tr></table>
</td></tr>
<tr><td style="padding:28px 24px 12px;color:#1a1d1e;font-size:16px;line-height:24px">
${linkSignature(bodyHtml(body, partnerUrl))}
${partnerLine}
</td></tr>
<tr><td style="padding:16px 24px 24px;border-top:1px solid #e5e7eb;color:#6b7280;font-size:12px;line-height:18px">
${escapeHtml(why)}<br>
Don't want to hear from TractorAuction.com about partnering? <a href="${escapeHtml(optOutUrl)}" style="color:#4a6741">Opt out</a>.
${address ? `<br>${escapeHtml(address)}` : ""}
</td></tr>
</table>
</td></tr></table>
</body></html>`

  return { text, html }
}
