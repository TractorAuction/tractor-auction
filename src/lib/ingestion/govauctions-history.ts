import { isAgEquipment } from "@/lib/ingestion/connectors/gsa-auctions"
import { canonicalMake, canonicalState, inferFromTitle } from "@/lib/ingestion/normalize"
import { createAdminClient } from "@/lib/supabase/admin"

/**
 * Backfills "recent sales" with completed GSA Auctions farm-equipment lots
 * from the GovAuctions open dataset (CC-BY 4.0, updated monthly):
 * https://govauctions.app/research/open-dataset
 *
 * GSA listings are U.S. government works, and GovAuctions publishes the
 * dataset for commercial reuse with attribution. The credit is shown wherever
 * recent sales appear (GOVAUCTIONS_CREDIT in lib/listings/attribution.ts). It is still GSA data, so it adds
 * price history, not a new auction source.
 *
 * The price is the last observed bid, not a confirmed hammer price, so only
 * lots the dataset marks as sold with a bid above zero are taken.
 */
export const GOVAUCTIONS_DATASET_URL =
  "https://raw.githubusercontent.com/benswork-space/us-government-surplus-dataset/main/us-gsa-surplus-auctions.json"


type DatasetRow = {
  id?: string
  title?: string
  state?: string
  current_or_final_bid?: number | string | null
  sold?: boolean | string
  ended_at?: string
  source_url?: string
}

export type HistoryImportResult = {
  dryRun: boolean
  datasetRows: number
  farmLots: number
  soldWithBid: number
  withMake: number
  alreadyStored: number
  imported: number
  byMake: Record<string, number>
  sample: string[]
}

const BATCH = 500
// Parts, power units and road equipment that match a farm make but aren't farm machines.
const NOT_EQUIPMENT =
  /\b(generators?|engines?|cylinders?|parts?|bucket|scoop|kit|tires?|wheels?|filters?|seats?|manuals?|graders?|dozer|motor grader|pump)\b/i
// GSA lists these trucks as "TRACTOR": Ford L/LT/FT series and International 4000-series.
const TRUCK_MODEL = /\b(ford\s+(?:l|lt|ft|ln|lnt)\d{3,4}|international(?: harvester)?\s+4\d{3})\b/i
const TRUCK = /\b(trucks?|semi|freightliner|kenworth|peterbilt|mack|volvo|international \d{4}|sterling|western star|trailer)\b/i

export async function importGovAuctionsHistory({ dryRun }: { dryRun: boolean }): Promise<HistoryImportResult> {
  const response = await fetch(GOVAUCTIONS_DATASET_URL, { cache: "no-store" })
  if (!response.ok) throw new Error(`GovAuctions dataset returned HTTP ${response.status}`)
  const rows = (await response.json()) as DatasetRow[]
  if (!Array.isArray(rows)) throw new Error("GovAuctions dataset is not a JSON array")

  const supabase = createAdminClient()
  const { data: gsa, error: gsaError } = await supabase
    .from("auction_sources")
    .select("id")
    .ilike("name", "GSA%")
    .limit(1)
    .maybeSingle()
  if (gsaError) throw new Error(`GSA source lookup failed: ${gsaError.message}`)

  // GSA calls semis "truck tractors" (Ford LT9000, Freightliner): not farm equipment.
  const farm = rows.filter((row) => row.title && isAgEquipment(row.title) && !TRUCK.test(row.title) && !TRUCK_MODEL.test(row.title) && !NOT_EQUIPMENT.test(row.title))
  const sold = farm.filter((row) => {
    const bid = Number(row.current_or_final_bid)
    return (row.sold === true || row.sold === "true") && Number.isFinite(bid) && bid > 0 && row.source_url
  })

  const candidates = sold
    .map((row) => {
      const inferred = inferFromTitle(row.title)
      const make = canonicalMake(inferred.make)
      return {
        title: row.title as string,
        listing_id: null,
        source_id: (gsa?.id as string | undefined) ?? null,
        make,
        model: inferred.model ?? null,
        year: inferred.year ? Number(inferred.year) : null,
        sold_price: Number(row.current_or_final_bid),
        sold_date: row.ended_at ? `${row.ended_at}T18:00:00Z` : null,
        auction_company: "GSA Auctions",
        location_state: canonicalState(row.state) ?? null,
        original_url: row.source_url as string,
      }
    })
    // A sale with no make shows as just "Equipment": not worth a row.
    .filter((row) => row.make)

  // Skip lots already stored, by the GSA listing URL (our own GSA sync archives some of them).
  const stored = new Set<string>()
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from("auction_results")
      .select("original_url")
      .not("original_url", "is", null)
      .range(from, from + 999)
    if (error) throw new Error(`Reading existing results failed: ${error.message}`)
    for (const row of data ?? []) stored.add(row.original_url as string)
    if (!data || data.length < 1000) break
  }
  const fresh = candidates.filter((row) => !stored.has(row.original_url))

  const byMake: Record<string, number> = {}
  for (const row of fresh) byMake[row.make as string] = (byMake[row.make as string] ?? 0) + 1

  let imported = 0
  if (!dryRun) {
    for (let i = 0; i < fresh.length; i += BATCH) {
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const batch = fresh.slice(i, i + BATCH).map(({ title: _title, ...row }) => row)
      const { error } = await supabase.from("auction_results").insert(batch)
      if (error) throw new Error(`Insert failed after ${imported} rows: ${error.message}`)
      imported += Math.min(BATCH, fresh.length - i)
    }
  }

  return {
    dryRun,
    datasetRows: rows.length,
    farmLots: farm.length,
    soldWithBid: sold.length,
    withMake: candidates.length,
    alreadyStored: candidates.length - fresh.length,
    imported,
    byMake,
    sample: fresh
      .slice(0, 200)
      .map((row) => `${row.title} => ${row.year ?? ""} ${row.make} ${row.model ?? ""} | $${row.sold_price}`),
  }
}
