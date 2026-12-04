import { likeLiteral } from "@/lib/outreach/opt-out"
import { createAdminClient } from "@/lib/supabase/admin"
import type { OutreachContact } from "@/types"

/**
 * Does this company have live listings on TractorAuction.com?
 *
 * FOMO 1 and FOMO 2 tell the recipient they are NOT listed, and the client's
 * brief says to use them only after confirming that. Outreach contacts rarely
 * carry a source_id, so a listing counts as theirs if any of these hold:
 *
 *   - source:  it comes from the contact's source, or from an auction source
 *              on the same website domain or with the same name
 *   - website: its original_url (the outbound link) is on the company's domain
 *   - name:    its auction_company is the company's name
 *
 * Only status = 'active' counts: that is what the public site shows.
 */
export type ListingPresence = {
  listed: boolean
  /** Active listings found (summed per signal, so an upper bound). */
  count: number
  /** Which signals found listings. */
  matchedBy: Array<"source" | "website" | "name">
  /** Which signals could be checked at all, so the UI can say how sure it is. */
  checked: Array<"source" | "website" | "name">
}

/** "https://www.Purplewave.com/foo" → "purplewave.com". */
export function domainOf(url?: string | null): string | undefined {
  if (!url) return undefined
  try {
    const host = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`).hostname.toLowerCase()
    return host.replace(/^www\./, "") || undefined
  } catch {
    return undefined
  }
}

function normalizeName(name: string) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()
}

export async function getListingPresence(
  contact: Pick<OutreachContact, "company_name" | "website_url" | "source_id">
): Promise<ListingPresence> {
  const supabase = createAdminClient()
  const domain = domainOf(contact.website_url)
  const name = contact.company_name.trim()

  const result: ListingPresence = { listed: false, count: 0, matchedBy: [], checked: ["name"] }

  // Sources: the linked one plus any on the same domain or with the same name.
  const { data: sources, error: sourcesError } = await supabase
    .from("auction_sources")
    .select("id, name, website_url")
  if (sourcesError) throw new Error(`Listing check failed: ${sourcesError.message}`)

  const sourceIds = new Set<string>()
  if (contact.source_id) sourceIds.add(contact.source_id)
  for (const source of sources ?? []) {
    const sameDomain = domain && domainOf(source.website_url as string) === domain
    const sameName = normalizeName(source.name as string) === normalizeName(name)
    if (sameDomain || sameName) sourceIds.add(source.id as string)
  }

  const active = () =>
    supabase.from("listings").select("id", { count: "exact", head: true }).eq("status", "active")

  const checks: Array<{ signal: ListingPresence["matchedBy"][number]; run: () => PromiseLike<{ count: number | null; error: { message: string } | null }> }> = [
    { signal: "name", run: () => active().ilike("auction_company", likeLiteral(name)) },
  ]
  if (sourceIds.size > 0) {
    result.checked.push("source")
    checks.push({ signal: "source", run: () => active().in("source_id", [...sourceIds]) })
  }
  if (domain) {
    result.checked.push("website")
    // "://purplewave.com/" and ".purplewave.com/" (any subdomain), but not
    // "notpurplewave.com/".
    const host = likeLiteral(domain)
    checks.push(
      { signal: "website", run: () => active().ilike("original_url", `%://${host}/%`) },
      { signal: "website", run: () => active().ilike("original_url", `%.${host}/%`) }
    )
  }

  const outcomes = await Promise.all(checks.map((check) => check.run()))
  outcomes.forEach(({ count, error }, index) => {
    if (error) throw new Error(`Listing check failed: ${error.message}`)
    if (count && count > 0) {
      result.count += count
      const signal = checks[index].signal
      if (!result.matchedBy.includes(signal)) result.matchedBy.push(signal)
    }
  })

  result.listed = result.count > 0
  return result
}
