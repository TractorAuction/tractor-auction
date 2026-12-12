import { FOUNDING_PARTNER_LIMIT } from "@/lib/outreach/campaign-templates"
import { createPublicClient } from "@/lib/supabase/public"

export type FoundingSpots = {
  limit: number
  taken: number
  left: number
}

/**
 * Founding Auction Partner spots for the public partner pages. Reads with the
 * anon client (auction_sources is publicly readable), so the page stays
 * cacheable. Null when the count can't be read: the page then leaves the
 * counter out instead of showing a made-up number.
 */
export async function getFoundingSpots(): Promise<FoundingSpots | null> {
  const supabase = createPublicClient()
  const { count, error } = await supabase
    .from("auction_sources")
    .select("id", { count: "exact", head: true })
    .eq("is_founding_partner", true)
  if (error) {
    console.error("[partner] founding spots:", error.message)
    return null
  }
  const taken = Math.min(count ?? 0, FOUNDING_PARTNER_LIMIT)
  return { limit: FOUNDING_PARTNER_LIMIT, taken, left: FOUNDING_PARTNER_LIMIT - taken }
}
