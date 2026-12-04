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

/** Blank-line separated paragraphs; a paragraph of "• " lines becomes a list. */
function bodyHtml(text: string): string {
  return text
    .trim()
    .split(/\n\s*\n/)
    .map((block) => {
      const lines = block.split("\n")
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

export function renderOutreachEmail(body: string, optOutUrl: string): { text: string; html: string } {
  const address = postalAddress()

  const text = [
    body.trim(),
    "",
    "--",
    "Don't want to hear from TractorAuction.com about partnering? Opt out here:",
    optOutUrl,
    address,
  ]
    .filter((line) => line !== undefined)
    .join("\n")

  const html = `<!doctype html><html><body style="margin:0;padding:0;background:#f3f4f2;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="background:#f3f4f2;padding:24px 12px"><tr><td align="center">
<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:600px;background:#ffffff;border-radius:10px;overflow:hidden">
<tr><td style="background:#1a1d1e;padding:18px 24px">
<a href="${SITE_URL}" style="text-decoration:none"><img src="${SITE_URL}/logo-white.png" alt="TractorAuction.com" height="40" style="display:block;height:40px;width:auto;border:0"></a>
</td></tr>
<tr><td style="padding:28px 24px 12px;color:#1a1d1e;font-size:16px;line-height:24px">
${bodyHtml(body)}
</td></tr>
<tr><td style="padding:16px 24px 24px;border-top:1px solid #e5e7eb;color:#6b7280;font-size:12px;line-height:18px">
Don't want to hear from TractorAuction.com about partnering? <a href="${escapeHtml(optOutUrl)}" style="color:#4a6741">Opt out</a>.
${address ? `<br>${escapeHtml(address)}` : ""}
</td></tr>
</table>
</td></tr></table>
</body></html>`

  return { text, html }
}
