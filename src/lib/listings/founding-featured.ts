import { listingsIndex, searchIndexEnabled } from "@/lib/meilisearch/client"
import { createAdminClient } from "@/lib/supabase/admin"

/**
 * Applies the founding partner perk (three months of free Featured Listings)
 * to listings: features every active listing of a founding partner whose
 * window is open, and un-features the ones this perk featured once the window
 * has closed or the spot was removed.
 *
 * Only listings marked featured_via_founding are ever un-featured, so a
 * listing featured by hand or through a sold placement keeps its flag.
 *
 * Runs after a spot is granted or removed, after every feed sync (so new
 * listings from a founding partner are featured straight away), and from the
 * ingest cron as the daily backstop that closes expired windows.
 */
export type FoundingFeaturedResult = {
  featured: number
  unfeatured: number
  /** Set when the search index couldn't be patched; the database is still right. */
  indexError?: string
}

export async function syncFoundingFeatured(
  options: { sourceId?: string; patchIndex?: boolean } = {}
): Promise<FoundingFeaturedResult> {
  const supabase = createAdminClient()
  const now = new Date().toISOString()

  let sourcesQuery = supabase
    .from("auction_sources")
    .select("id")
    .eq("is_founding_partner", true)
    .gt("featured_until", now)
  if (options.sourceId) sourcesQuery = sourcesQuery.eq("id", options.sourceId)
  const { data: sources, error: sourcesError } = await sourcesQuery
  if (sourcesError) throw new Error(`founding featured: ${sourcesError.message}`)

  const openIds = (sources ?? []).map((row) => row.id as string)

  // Turn on: active, not yet featured listings of sources in their window.
  let featuredIds: string[] = []
  if (openIds.length > 0) {
    const { data, error } = await supabase
      .from("listings")
      .update({ is_featured: true, featured_via_founding: true })
      .in("source_id", openIds)
      .eq("status", "active")
      .eq("is_featured", false)
      .select("id")
    if (error) throw new Error(`founding featured (on): ${error.message}`)
    featuredIds = (data ?? []).map((row) => row.id as string)
  }

  // Turn off: listings this perk featured whose source's window is closed.
  let offQuery = supabase
    .from("listings")
    .update({ is_featured: false, featured_via_founding: false })
    .eq("featured_via_founding", true)
  if (options.sourceId) offQuery = offQuery.eq("source_id", options.sourceId)
  // ids are uuids from our own table, safe in the filter string
  if (openIds.length > 0) offQuery = offQuery.not("source_id", "in", `(${openIds.join(",")})`)
  const { data: offRows, error: offError } = await offQuery.select("id")
  if (offError) throw new Error(`founding featured (off): ${offError.message}`)
  const unfeaturedIds = (offRows ?? []).map((row) => row.id as string)

  const result: FoundingFeaturedResult = {
    featured: featuredIds.length,
    unfeatured: unfeaturedIds.length,
  }

  // Best effort, like every other index write: Postgres is the source of truth.
  if (options.patchIndex && searchIndexEnabled() && (featuredIds.length > 0 || unfeaturedIds.length > 0)) {
    try {
      await listingsIndex()
        .updateDocuments([
          ...featuredIds.map((id) => ({ id, is_featured: true })),
          ...unfeaturedIds.map((id) => ({ id, is_featured: false })),
        ])
        .waitTask()
    } catch (error) {
      result.indexError = error instanceof Error ? error.message : String(error)
      console.error("[founding-featured] index patch failed:", result.indexError)
    }
  }

  return result
}
