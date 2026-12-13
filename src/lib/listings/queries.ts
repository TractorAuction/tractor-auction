import { boundingBox, distanceMiles, geocodeZip } from "@/lib/geo/zip"
import { createClient } from "@/lib/supabase/server"
import type { AuctionSource, Listing, SearchFilters, SearchResult, SortOption } from "@/types"

export const DEFAULT_PAGE_SIZE = 24

// Every listing query pulls its source alongside it so cards and detail pages
// can render the auction-house badge without a second round trip.
const LISTING_SELECT = "*, source:auction_sources(*)"

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

type Row = Record<string, unknown>

/** Postgres nulls become undefined so optional fields match the Listing type. */
function optional<T>(value: unknown): T | undefined {
  return value === null || value === undefined ? undefined : (value as T)
}

function toNumber(value: unknown): number | undefined {
  if (value === null || value === undefined) return undefined
  const parsed = typeof value === "number" ? value : Number(value)
  return Number.isFinite(parsed) ? parsed : undefined
}

/** images is jsonb, so it can arrive as an array, a JSON string, or null. */
function toImages(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((item): item is string => typeof item === "string")
  if (typeof value === "string") {
    try {
      const parsed: unknown = JSON.parse(value)
      return Array.isArray(parsed)
        ? parsed.filter((item): item is string => typeof item === "string")
        : []
    } catch {
      return []
    }
  }
  return []
}

export function mapListing(row: Row): Listing {
  const source = row.source as Row | null

  return {
    id: row.id as string,
    external_id: optional<string>(row.external_id),
    source_id: row.source_id as string,
    source: source
      ? {
          id: source.id as string,
          name: source.name as string,
          website_url: source.website_url as string,
          logo_url: optional<string>(source.logo_url),
          description: optional<string>(source.description),
          geographic_coverage: optional<string>(source.geographic_coverage),
          integration_type: (optional<string>(source.integration_type) ??
            "manual") as AuctionSource["integration_type"],
          api_endpoint: optional<string>(source.api_endpoint),
          status: (optional<string>(source.status) ?? "pending") as AuctionSource["status"],
          is_featured: Boolean(source.is_featured),
          is_sponsored: Boolean(source.is_sponsored),
          last_synced_at: optional<string>(source.last_synced_at),
          created_at: source.created_at as string,
        }
      : undefined,
    title: optional<string>(row.title),
    equipment_category: (optional<string>(row.equipment_category)) ?? "tractor",
    make: optional<string>(row.make),
    model: optional<string>(row.model),
    year: toNumber(row.year),
    horsepower: toNumber(row.horsepower),
    hours: toNumber(row.hours),
    condition: optional<string>(row.condition),
    drive_type: optional<string>(row.drive_type),
    serial_number: optional<string>(row.serial_number),
    lot_number: optional<string>(row.lot_number),
    location_city: optional<string>(row.location_city),
    location_state: optional<string>(row.location_state),
    location_zip: optional<string>(row.location_zip),
    location_lat: toNumber(row.location_lat),
    location_lng: toNumber(row.location_lng),
    auction_company: optional<string>(row.auction_company),
    auction_end_date: optional<string>(row.auction_end_date),
    auction_type: optional<string>(row.auction_type),
    current_bid: toNumber(row.current_bid),
    buy_it_now_price: toNumber(row.buy_it_now_price),
    description: optional<string>(row.description),
    images: toImages(row.images),
    original_url: row.original_url as string,
    is_featured: Boolean(row.is_featured),
    is_sponsored: Boolean(row.is_sponsored),
    sponsored_rank: toNumber(row.sponsored_rank),
    status: (optional<string>(row.status) ?? "active") as Listing["status"],
    sold_price: toNumber(row.sold_price),
    sold_date: optional<string>(row.sold_date),
    last_synced_at: optional<string>(row.last_synced_at),
    created_at: row.created_at as string,
    updated_at: row.updated_at as string,
  }
}

// PostgREST reads `or()` as a comma-separated list wrapped in parentheses, and
// treats % as a wildcard, so those characters must not survive from user input.
/**
 * A typed search becomes a prefix query on listings.search_vector
 * (migration 0018): every word must match title, make, model or description,
 * stemmed ("tractors" finds "tractor") and as a prefix ("kub" finds "Kubota",
 * "5075" finds "5075E"). Only letters and digits survive, so nothing typed can
 * reach the tsquery syntax.
 */
function toPrefixTsQuery(query: string): string {
  return (query.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])
    .slice(0, 8)
    .map((word) => `${word}:*`)
    .join(" & ")
}

const SORT_COLUMNS: Record<Exclude<SortOption, "distance">, { column: string; ascending: boolean }> = {
  // Listings with no end date sort last rather than pretending to be urgent.
  ending_soon: { column: "auction_end_date", ascending: true },
  recently_added: { column: "created_at", ascending: false },
  price_asc: { column: "current_bid", ascending: true },
  price_desc: { column: "current_bid", ascending: false },
}

export async function searchListings(
  filters: SearchFilters = {},
  page = 1,
  pageSize = DEFAULT_PAGE_SIZE
): Promise<SearchResult> {
  const supabase = await createClient()
  const safePage = Math.max(1, Math.trunc(page) || 1)
  const from = (safePage - 1) * pageSize

  // The end-date guard covers the gap between an auction closing and the next
  // expiry sweep, so a closed lot never shows as live for up to a cron interval.
  let query = supabase
    .from("listings")
    .select(LISTING_SELECT, { count: "exact" })
    .eq("status", "active")
    .or(`auction_end_date.is.null,auction_end_date.gte.${new Date().toISOString()}`)

  const search = filters.query ? toPrefixTsQuery(filters.query) : ""
  if (search) {
    query = query.textSearch("search_vector", search, { config: "english" })
  }

  if (filters.equipment_category) query = query.eq("equipment_category", filters.equipment_category)
  if (filters.make) query = query.ilike("make", filters.make)
  if (filters.model) query = query.ilike("model", filters.model)
  if (filters.location_state) query = query.eq("location_state", filters.location_state)
  if (filters.source_id) query = query.eq("source_id", filters.source_id)

  if (filters.year_min !== undefined) query = query.gte("year", filters.year_min)
  if (filters.year_max !== undefined) query = query.lte("year", filters.year_max)
  if (filters.horsepower_min !== undefined) query = query.gte("horsepower", filters.horsepower_min)
  if (filters.horsepower_max !== undefined) query = query.lte("horsepower", filters.horsepower_max)
  if (filters.hours_max !== undefined) query = query.lte("hours", filters.hours_max)
  if (filters.price_min !== undefined) query = query.gte("current_bid", filters.price_min)
  if (filters.price_max !== undefined) query = query.lte("current_bid", filters.price_max)
  if (filters.ending_before) query = query.lte("auction_end_date", filters.ending_before)

  // Fallback path only (Meilisearch does true radius + distance sort): a
  // lat/lng box around the radius, which over-includes the corners slightly.
  const origin = geocodeZip(filters.zip)
  if (origin && filters.radius_miles) {
    const box = boundingBox(origin, filters.radius_miles)
    query = query
      .gte("location_lat", box.minLat)
      .lte("location_lat", box.maxLat)
      .gte("location_lng", box.minLng)
      .lte("location_lng", box.maxLng)
  }

  const sort =
    SORT_COLUMNS[
      !filters.sort_by || filters.sort_by === "distance" ? "ending_soon" : filters.sort_by
    ]

  const { data, error, count } = await query
    .order(sort.column, { ascending: sort.ascending, nullsFirst: false })
    .range(from, from + pageSize - 1)

  if (error) throw new Error(`Failed to search listings: ${error.message}`)

  return {
    listings: (data ?? []).map((row) => mapListing(row as Row)),
    total: count ?? 0,
    page: safePage,
    pageSize,
  }
}

export async function getListing(id: string): Promise<Listing | null> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from("listings")
    .select(LISTING_SELECT)
    .eq("id", id)
    .maybeSingle()

  // A malformed uuid is a 404 to the visitor, not a server error.
  if (error) {
    if (error.code === "22P02") return null
    throw new Error(`Failed to load listing: ${error.message}`)
  }

  return data ? mapListing(data as Row) : null
}

/**
 * Batch fetch for the comparison page. Returns listings in the order the ids
 * were requested — the compare page's column order is the order the visitor
 * selected things in, and Postgres doesn't promise to preserve `IN (...)` order.
 * A malformed or since-deleted id is silently dropped rather than erroring the
 * whole comparison.
 */
export async function getListingsByIds(ids: string[]): Promise<Listing[]> {
  const uuids = ids.filter((id) => UUID_RE.test(id))
  if (uuids.length === 0) return []

  const supabase = await createClient()
  const { data, error } = await supabase.from("listings").select(LISTING_SELECT).in("id", uuids)

  if (error) throw new Error(`Failed to load listings: ${error.message}`)

  const byId = new Map((data ?? []).map((row) => [(row as Row).id as string, row as Row]))
  return uuids
    .map((id) => byId.get(id))
    .filter((row): row is Row => Boolean(row))
    .map((row) => mapListing(row))
}

/** Same make first, then anything else in the category, never the listing itself. */
export async function getSimilarListings(listing: Listing, limit = 4): Promise<Listing[]> {
  const supabase = await createClient()

  const base = () =>
    supabase
      .from("listings")
      .select(LISTING_SELECT)
      .eq("status", "active")
      .neq("id", listing.id)
      .order("auction_end_date", { ascending: true, nullsFirst: false })
      .limit(limit)

  const collected = new Map<string, Listing>()

  if (listing.make) {
    const { data } = await base().eq("make", listing.make)
    for (const row of data ?? []) {
      const item = mapListing(row as Row)
      collected.set(item.id, item)
    }
  }

  if (collected.size < limit) {
    const { data } = await base().eq("equipment_category", listing.equipment_category)
    for (const row of data ?? []) {
      if (collected.size >= limit) break
      const item = mapListing(row as Row)
      if (!collected.has(item.id)) collected.set(item.id, item)
    }
  }

  return Array.from(collected.values()).slice(0, limit)
}

export type FilterFacets = {
  makes: string[]
  states: string[]
  sources: { id: string; name: string }[]
}

/**
 * Options for the filter dropdowns. Postgres has no DISTINCT through PostgREST,
 * so values are deduped here over a capped scan — fine at seed scale, and this
 * moves to Meilisearch facets once the search index is live (Day 7).
 */
/** Small table, always fresh, shared by both the Postgres and Meilisearch
 *  facet paths — neither needs its own copy of this query. */
export async function getActiveSources(): Promise<FilterFacets["sources"]> {
  const supabase = await createClient()
  const { data } = await supabase
    .from("auction_sources")
    .select("id, name")
    .eq("status", "active")
    .order("name")

  return (data ?? []).map((row) => ({
    id: (row as Row).id as string,
    name: (row as Row).name as string,
  }))
}

export async function getFilterFacets(): Promise<FilterFacets> {
  const supabase = await createClient()

  const [listingsResult, sources] = await Promise.all([
    supabase
      .from("listings")
      .select("make, location_state")
      .eq("status", "active")
      .limit(2000),
    getActiveSources(),
  ])

  const makes = new Set<string>()
  const states = new Set<string>()

  for (const row of listingsResult.data ?? []) {
    const record = row as Row
    const make = optional<string>(record.make)
    const state = optional<string>(record.location_state)
    if (make) makes.add(make)
    if (state) states.add(state)
  }

  return {
    makes: Array.from(makes).sort(),
    states: Array.from(states).sort(),
    sources,
  }
}

/** The homepage's "Active Tractor Auctions" row: tractors only, by design. */
export async function getFeaturedListings(limit = 4): Promise<Listing[]> {
  const { listings } = await searchListings(
    { equipment_category: "tractor", sort_by: "ending_soon" },
    1,
    limit * 4
  )
  const featured = listings.filter((listing) => listing.is_featured || listing.is_sponsored)
  // Fall back to the soonest-ending listings so the homepage is never empty
  // before any placements have been sold.
  return (featured.length > 0 ? featured : listings).slice(0, limit)
}

export async function getRecentlyAdded(limit = 4): Promise<Listing[]> {
  const { listings } = await searchListings({ sort_by: "recently_added" }, 1, limit)
  return listings
}

export async function getEndingSoon(limit = 4): Promise<Listing[]> {
  const { listings } = await searchListings({ sort_by: "ending_soon" }, 1, limit)
  return listings
}

/** How many live listings a landing page would show. An empty category or
 *  state page is kept out of search engines until it has inventory. */
export async function countActiveListings(filters: SearchFilters): Promise<number> {
  const { total } = await searchListings(filters, 1, 1)
  return total
}

/** The homepage inventory figure. Same definition of "active" as search. */
export async function getActiveListingCount(): Promise<number> {
  const supabase = await createClient()
  const { count, error } = await supabase
    .from("listings")
    .select("id", { count: "exact", head: true })
    .eq("status", "active")
    .or(`auction_end_date.is.null,auction_end_date.gte.${new Date().toISOString()}`)

  if (error) throw new Error(`Failed to count listings: ${error.message}`)
  return count ?? 0
}

export type SourceSummary = { id: string; name: string; logo_url?: string }

/**
 * Sources that actually have live listings right now. The homepage names these
 * and only these — naming an auction house we have no feed from would claim a
 * partnership that does not exist.
 */
export async function getLiveSources(): Promise<SourceSummary[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("auction_sources")
    .select("id, name, logo_url, listings!inner(id)")
    .eq("status", "active")
    .eq("listings.status", "active")
    .limit(1, { referencedTable: "listings" })
    .order("name")

  if (error) throw new Error(`Failed to load live sources: ${error.message}`)

  return (data ?? []).map((row) => ({
    id: (row as Row).id as string,
    name: (row as Row).name as string,
    logo_url: optional<string>((row as Row).logo_url),
  }))
}

export type AuctionResult = {
  id: string
  title: string
  make?: string
  finalPrice?: number
  soldDate?: string
  auctionCompany?: string
}

/** Most recent closed auctions from the archive, newest first. */
export async function getRecentResults(limit = 4): Promise<AuctionResult[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("auction_results")
    .select("id, make, model, year, sold_price, sold_date, auction_company")
    .not("sold_price", "is", null)
    .not("make", "is", null)
    .neq("make", "")
    .order("sold_date", { ascending: false, nullsFirst: false })
    .limit(limit)

  if (error) throw new Error(`Failed to load auction results: ${error.message}`)

  return (data ?? []).map((row) => {
    const record = row as Row
    return {
      id: record.id as string,
      title: [record.year, record.make, record.model].filter(Boolean).join(" ") || "Equipment",
      make: optional<string>(record.make),
      finalPrice: toNumber(record.sold_price),
      soldDate: optional<string>(record.sold_date),
      auctionCompany: optional<string>(record.auction_company),
    }
  })
}
