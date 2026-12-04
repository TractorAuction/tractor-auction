import crypto from "node:crypto"

import { SITE_URL } from "@/lib/seo/slug"

/**
 * Signed opt-out links for outreach email. Same idea as the alert unsubscribe
 * token (lib/alerts/unsubscribe-token.ts), and the same secret, but keyed by
 * email address rather than user id: outreach recipients have no account.
 *
 * The HMAC input is prefixed so an alerts token can never pass as an outreach
 * token or the other way round.
 */
const PURPOSE = "outreach-opt-out:"

function secret(): string {
  const value = process.env.ALERTS_UNSUBSCRIBE_SECRET
  if (!value || value.startsWith("your_")) {
    throw new Error(
      "ALERTS_UNSUBSCRIBE_SECRET is not configured. Outreach emails need it for their opt-out link."
    )
  }
  return value
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase()
}

/** Escapes LIKE wildcards so an address in an ilike filter matches only itself. */
export function likeLiteral(value: string) {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`)
}

function sign(email: string): string {
  return crypto.createHmac("sha256", secret()).update(PURPOSE + email).digest("base64url")
}

export function signOptOutToken(email: string): string {
  const normalized = normalizeEmail(email)
  return `${Buffer.from(normalized).toString("base64url")}.${sign(normalized)}`
}

/** The email address the token is valid for, or null if malformed or forged. */
export function verifyOptOutToken(token: string): string | null {
  const [encoded, signature] = token.split(".")
  if (!encoded || !signature) return null

  const email = Buffer.from(encoded, "base64url").toString("utf8")
  if (!email.includes("@") || email !== normalizeEmail(email)) return null

  const a = Buffer.from(signature)
  const b = Buffer.from(sign(email))
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null

  return email
}

export function optOutUrl(email: string): string {
  return `${SITE_URL}/api/outreach/unsubscribe?token=${signOptOutToken(email)}`
}
