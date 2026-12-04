import { NextResponse } from "next/server"

import { verifyOptOutToken } from "@/lib/outreach/opt-out"
import { createAdminClient } from "@/lib/supabase/admin"

/**
 * Opt-out from outreach email.
 *
 * GET shows a single page with one button; POST records the opt-out. Unlike
 * alert unsubscribes (which act on GET), outreach goes to business inboxes
 * whose security scanners open every link in an email, and a GET that acted
 * would opt recipients out before they'd read a word. One page with one
 * button still meets CAN-SPAM's single-page requirement.
 *
 * POST is also what mail clients send for the List-Unsubscribe one-click
 * button (RFC 8058), so that path needs no page at all.
 */
export const dynamic = "force-dynamic"

function page(body: string, status: number) {
  return new NextResponse(
    `<!doctype html><html><head><meta charset="utf-8"><title>Email preferences — TractorAuction.com</title>` +
      `<meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">` +
      `<style>body{font-family:system-ui,sans-serif;max-width:32rem;margin:4rem auto;padding:0 1.5rem;color:#1a1d1e}` +
      `a{color:#4a6741}button{font:inherit;background:#4a6741;color:#fff;border:0;border-radius:8px;padding:.6rem 1.2rem;cursor:pointer}</style>` +
      `</head><body>${body}<p><a href="/">Back to TractorAuction.com</a></p></body></html>`,
    { status, headers: { "content-type": "text/html; charset=utf-8" } }
  )
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")
}

function readToken(request: Request): { token: string | null; email: string | null; failed?: boolean } {
  const token = new URL(request.url).searchParams.get("token")
  if (!token) return { token: null, email: null }
  try {
    return { token, email: verifyOptOutToken(token) }
  } catch (error) {
    console.error("[api/outreach/unsubscribe]", error)
    return { token, email: null, failed: true }
  }
}

const unavailable = () =>
  page("<p>Opting out is temporarily unavailable. Please try again shortly, or reply to the email asking us to stop.</p>", 503)
const invalid = () =>
  page("<p>This opt-out link is invalid. Reply to the email asking us to stop and we will.</p>", 400)

export async function GET(request: Request) {
  const { token, email, failed } = readToken(request)
  if (failed) return unavailable()
  if (!token || !email) return invalid()

  return page(
    `<p>Stop partnership emails from TractorAuction.com to <strong>${escapeHtml(email)}</strong>?</p>` +
      `<form method="post" action="/api/outreach/unsubscribe?token=${encodeURIComponent(token)}">` +
      `<input type="hidden" name="source" value="link"><button type="submit">Opt out</button></form>`,
    200
  )
}

/** Escapes LIKE wildcards so the address matches only itself. */
function likeLiteral(value: string) {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`)
}

export async function POST(request: Request) {
  const { token, email, failed } = readToken(request)
  if (failed) return unavailable()
  if (!token || !email) return invalid()

  const form = await request.formData().catch(() => null)
  const method = form?.get("source") === "link" ? "link" : "one_click"

  const supabase = createAdminClient()
  const { error } = await supabase
    .from("outreach_opt_outs")
    .upsert({ email, method }, { onConflict: "email", ignoreDuplicates: true })

  if (error) {
    console.error("[api/outreach/unsubscribe]", error.message)
    return page("<p>Something went wrong. Please try again, or reply to the email asking us to stop.</p>", 500)
  }

  // Flags every CRM row at this inbox. Best effort: the table above is what
  // blocks sending, so a failure here doesn't undo the opt-out.
  const { error: flagError } = await supabase
    .from("outreach_contacts")
    .update({ opted_out_at: new Date().toISOString() })
    .ilike("contact_email", likeLiteral(email))
    .is("opted_out_at", null)
  if (flagError) console.error("[api/outreach/unsubscribe] flag contacts", flagError.message)

  return page(
    `<p>Done. <strong>${escapeHtml(email)}</strong> won't receive any more partnership emails from TractorAuction.com.</p>`,
    200
  )
}
