import { Meilisearch } from "meilisearch"

/**
 * Site search runs on Postgres full-text search by default
 * (listings.search_vector, migration 0018). Meilisearch is an opt-in upgrade:
 * it's used only when SEARCH_ENGINE=meilisearch and MEILISEARCH_HOST is set.
 * With it off, nothing here is called: no index writes on sync, no lookups
 * on search, so a missing or expired Meilisearch project can't cause errors.
 */
export function searchIndexEnabled(): boolean {
  return process.env.SEARCH_ENGINE?.trim().toLowerCase() === "meilisearch" && Boolean(process.env.MEILISEARCH_HOST)
}

let client: Meilisearch | undefined

/**
 * Server-only client, authenticated with the admin key. Never import this into
 * a client component — it can write, delete the index, and read every field
 * regardless of what's meant to stay off the public internet. Created on first
 * use so an unset MEILISEARCH_HOST doesn't fail at import.
 */
export function meilisearchClient(): Meilisearch {
  client ??= new Meilisearch({
    host: process.env.MEILISEARCH_HOST!,
    apiKey: process.env.MEILISEARCH_API_KEY,
  })
  return client
}

export const LISTINGS_INDEX = "listings"

export function listingsIndex() {
  return meilisearchClient().index<ListingDocument>(LISTINGS_INDEX)
}

/**
 * What actually lives in the index: a flat, filterable/sortable/searchable
 * subset of a Listing, not the full record. Meilisearch answers "which ids
 * match, in what order, with what facet counts" — the full row (joined source,
 * every column) is always re-fetched from Postgres afterward. That keeps
 * Postgres the single place the full Listing shape is maintained, so a source
 * rename or a newly-added column never needs a reindex to show up correctly.
 */
export type ListingDocument = {
  id: string
  title: string
  make: string
  model: string
  description: string
  equipment_category: string
  year: number | null
  horsepower: number | null
  hours: number | null
  current_bid: number | null
  buy_it_now_price: number | null
  location_state: string
  source_id: string
  status: string
  is_featured: boolean
  is_sponsored: boolean
  /** Epoch ms. Stored numeric rather than ISO text so `sort` is unambiguous
   *  and a missing date can be pushed to either end of "ending soon". */
  auction_end_date: number | null
  created_at: number
  /** Meilisearch's reserved geo field; null when the listing has no location. */
  _geo: { lat: number; lng: number } | null
}

export const LISTINGS_INDEX_SETTINGS = {
  // Order is relevance priority: a hit in the title should always outrank the
  // same word only appearing in the description.
  searchableAttributes: ["title", "make", "model", "description"],
  filterableAttributes: [
    "status",
    "equipment_category",
    "make",
    "model",
    "location_state",
    "source_id",
    "year",
    "horsepower",
    "hours",
    "current_bid",
    "auction_end_date",
    "is_featured",
    "is_sponsored",
    "_geo",
  ],
  sortableAttributes: ["auction_end_date", "created_at", "current_bid", "_geo"],
}
