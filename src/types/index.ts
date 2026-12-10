export type AuctionSource = {
  id: string
  name: string
  website_url: string
  logo_url?: string
  description?: string
  geographic_coverage?: string
  integration_type:
    | "api"
    | "rss"
    | "xml"
    | "csv"
    | "manual"
    | "ftp"
    | "email"
    | "google_sheets"
  api_endpoint?: string
  status: "active" | "inactive" | "pending"
  is_featured: boolean
  is_sponsored: boolean
  /** One of the first 25 Founding Auction Partners (capped in the database). */
  is_founding_partner?: boolean
  founding_partner_since?: string
  /** End of the founding partner's free Featured Listings window. */
  featured_until?: string
  last_synced_at?: string
  created_at: string
  /**
   * Connector configuration for this source's feed: where it lives and how its
   * fields map onto listings columns. Shaped by FeedConfig in lib/ingestion.
   */
  feed_config?: Record<string, unknown>
  /** Only true once the feed is authorized and its mapping is verified. */
  sync_enabled?: boolean
  sync_interval_minutes?: number
  last_sync_status?: "running" | "success" | "partial" | "failed"
  last_sync_error?: string
}

export type SyncRun = {
  id: string
  source_id: string
  status: "running" | "success" | "partial" | "failed"
  trigger: "cron" | "manual" | "backfill"
  started_at: string
  finished_at?: string
  duration_ms?: number
  items_seen: number
  items_created: number
  items_updated: number
  items_skipped: number
  items_expired: number
  item_errors: Array<{ externalId?: string; reason: string }>
  error_message?: string
  created_at: string
}

export type Listing = {
  id: string
  external_id?: string
  source_id: string
  source?: AuctionSource
  title?: string
  equipment_category: string
  make?: string
  model?: string
  year?: number
  horsepower?: number
  hours?: number
  condition?: string
  drive_type?: string
  serial_number?: string
  lot_number?: string
  location_city?: string
  location_state?: string
  location_zip?: string
  location_lat?: number
  location_lng?: number
  auction_company?: string
  auction_end_date?: string
  auction_type?: string
  current_bid?: number
  buy_it_now_price?: number
  description?: string
  images: string[]
  original_url: string
  is_featured: boolean
  is_sponsored: boolean
  sponsored_rank?: number
  status: "active" | "expired" | "sold"
  sold_price?: number
  sold_date?: string
  last_synced_at?: string
  created_at: string
  updated_at: string
}

export type OutreachContact = {
  id: string
  company_name: string
  website_url?: string
  contact_name?: string
  contact_email?: string
  contact_phone?: string
  geographic_coverage?: string
  inventory_type?: string
  existing_api_info?: string
  /** 1 (highest priority) to 7. Drives the outreach email angle. */
  tier?: number
  integration_request?: string
  status:
    | "pending"
    | "contacted"
    | "follow_up"
    | "responded"
    | "api_requested"
    | "api_received"
    | "integration_pending"
    | "integrated"
    | "declined"
    | "no_response"
  outreach_date?: string
  follow_up_date?: string
  response_date?: string
  notes?: string
  source_id?: string
  /** Set when this contact's address opted out; sending to it is refused. */
  opted_out_at?: string
  /** Founding partner campaign: id of the last sequence step sent (or skipped). */
  campaign_last_step?: string
  campaign_stopped_at?: string
  campaign_stop_reason?: "completed" | "manual"
  /** Set by the Resend webhook: the address hard-bounced or reported spam. */
  email_problem?: "bounced" | "complained"
  email_problem_at?: string
  created_at: string
}

/** "distance" only applies when a ZIP is given; it falls back to ending_soon otherwise. */
export type SortOption = "ending_soon" | "recently_added" | "price_asc" | "price_desc" | "distance"

export type SearchFilters = {
  query?: string
  equipment_category?: string
  make?: string
  model?: string
  year_min?: number
  year_max?: number
  horsepower_min?: number
  horsepower_max?: number
  hours_max?: number
  price_min?: number
  price_max?: number
  location_state?: string
  source_id?: string
  ending_before?: string
  /** Buyer's ZIP; with radius_miles, limits results to that distance. */
  zip?: string
  /** Miles from zip. Undefined = nationwide (zip then only drives "nearest" sort). */
  radius_miles?: number
  sort_by?: SortOption
}

export type SavedSearch = {
  id: string
  user_id: string
  name: string
  filters: SearchFilters
  alert_enabled: boolean
  created_at: string
}

export type SearchResult = {
  listings: Listing[]
  total: number
  page: number
  pageSize: number
}

/** Consistent envelope for every API route response. */
export type ApiResponse<T> = { data: T; error: null } | { data: null; error: string }
