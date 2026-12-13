import { fetchFeed } from "../fetch"
import { cacheImages, type ImageToCache } from "../image-cache"
import { LOGISTICS_NOISE } from "../normalize"
import type { Connector, ConnectorContext, RawItem } from "../types"

/**
 * GSA Auctions — a free, public, self-service federal API
 * (gsa.github.io/auctions_api), not a partner feed. No outreach needed: the
 * blocker here is a free api.data.gov key, not a reply from anyone.
 *
 * This is a dedicated connector, not the generic json-api one, for two
 * reasons neither a fieldMap can express:
 *
 *   1. Relevance. GSA Auctions sells every category of federal surplus —
 *      office furniture, modems, vehicles, everything — not just agricultural
 *      equipment. Ingesting it wholesale would mean filing cabinets showing
 *      up on a tractor auction site. isAgEquipment() (below) filters to a
 *      deliberately strict set of unambiguous phrases and named ag-equipment
 *      manufacturers — not normalize.ts's CATEGORY_PATTERNS, whose bare
 *      generic words ("disc", "header", "plow") are safe only when every
 *      candidate is already known ag equipment, which isn't true here.
 *   2. Identity. Each result is one lot within a sale, but the only globally
 *      unique id is the (saleNo, lotNo) pair — lotNo alone repeats across
 *      sales. The composite is built here rather than adding a generic
 *      "join two fields" concept to FeedConfig for a need only this source has.
 *
 * The live response shape (camelCase keys, a flat HTML description string, a
 * `Results` envelope) differs from GSA's own published OpenAPI spec (which
 * documents PascalCase keys and a nested LotInfo array) — confirmed by an
 * actual request, not assumed from the docs.
 */
export const gsaAuctionsConnector: Connector = {
  name: "gsa-auctions",

  async fetchItems({ source, config, deadline }: ConnectorContext) {
    const url = config.url ?? "https://api.gsa.gov/assets/gsaauctions/v2/auctions"

    const keyEnv = config.authHeaderEnv ?? "GSA_AUCTIONS_API_KEY"
    const apiKey = process.env[keyEnv]
    if (!apiKey) {
      throw new Error(
        `${keyEnv} is not set. Register a free key at https://api.data.gov/signup/ ` +
          `(instant, no approval wait) — GSA Auctions needs no outreach, just this key.`
      )
    }

    // The endpoint returns all ~1,400 federal lots (about 4 MB) in one response
    // and regularly takes close to 20s, the shared default timeout. One longer
    // attempt fits inside the cron's 60s ceiling; three retries of it would not,
    // and a miss is simply retried on the next tick.
    const body = await fetchFeed(url, {
      headers: { [config.authHeaderName ?? "X-API-KEY"]: apiKey },
      timeoutMs: 40_000,
      attempts: 1,
    })

    let parsed: unknown
    try {
      parsed = JSON.parse(body)
    } catch {
      throw new Error(`GSA Auctions API at ${url} did not return valid JSON`)
    }

    const results = (parsed as { Results?: unknown[] })?.Results
    if (!Array.isArray(results)) {
      throw new Error(`GSA Auctions API response had no "Results" array`)
    }

    const items: RawItem[] = []
    const photos: ImageToCache[] = []
    let skippedIrrelevant = 0

    for (const entry of results) {
      if (!entry || typeof entry !== "object") continue
      const lot = entry as Record<string, unknown>

      const itemName = str(lot.itemName)
      const description = stripHtml(str(lot.lotInfo))

      if (!isAgEquipment([itemName, description].filter(Boolean).join(" ")) || isNonFarmLot(itemName ?? "")) {
        skippedIrrelevant += 1
        continue
      }

      const saleNo = str(lot.saleNo)
      const lotNo = str(lot.lotNo)
      if (!saleNo || !lotNo) continue // can't build a stable id without both

      items.push({
        external_id: `${saleNo}-${lotNo}`,
        title: itemName,
        description,
        location_city: str(lot.propertyCity),
        location_state: str(lot.propertyState),
        // GSA's own zip field has a known server-side bug concatenating a
        // literal "null" onto some values (e.g. "62703null"); parseInteger-
        // style validation elsewhere in the pipeline isn't applied to zip
        // (it's stored as free text), so this is cleaned up here instead.
        location_zip: str(lot.propertyZip)?.replace(/null$/, "") || undefined,
        auction_company: "GSA Auctions",
        auction_end_date: endOfDayCentral(str(lot.aucEndDt)),
        // highBidAmount is a JSON number (or null before the first bid), not a
        // string; reading it through str() silently dropped every bid.
        current_bid: numberText(lot.highBidAmount),
        hours: extractHours(description),
        horsepower: extractHorsepower(description),
        // lot.imageURL is cached below, not stored as-is: GSA says it is not
        // a public endpoint (a browser gets 401), but that we may download
        // and cache the photos. See lib/ingestion/image-cache.ts.
        original_url: str(lot.itemDescURL),
      })

      const imageUrl = str(lot.imageURL)
      if (imageUrl && /^https:\/\//i.test(imageUrl)) {
        photos.push({ externalId: `${saleNo}-${lotNo}`, url: imageUrl })
      }
    }

    // Only the ag lots that survived the filter above, so a handful of photos
    // per run rather than GSA's whole catalogue. A lot whose photo is not
    // cached yet keeps its stock photo until a later run stores it.
    const cached = await cacheImages("gsa", photos, { deadline })
    for (const item of items) {
      const url = cached.urls.get(item.external_id as string)
      if (url) item.images = url
    }
    console.log(
      `[gsa-auctions] photos: ${cached.urls.size} of ${photos.length} cached (${cached.downloaded} new this run)`
    )
    for (const error of cached.errors.slice(0, 5)) console.warn("[gsa-auctions] photo:", error)

    if (skippedIrrelevant > 0) {
      console.log(
        `[gsa-auctions] skipped ${skippedIrrelevant} of ${results.length} lots as not ag/heavy equipment (source: ${source.name})`
      )
    }

    return { items, truncated: false }
  },
}

/**
 * Purpose-built for GSA, not a reuse of normalize.ts's CATEGORY_PATTERNS.
 * Those patterns classify an item already known to be ag equipment into one
 * of 7 categories, and include single generic words like "disc", "header",
 * and "plow" that are safe in that context (every candidate is already a
 * tractor-adjacent listing) but produce false positives against *all*
 * federal surplus — a pickup truck's "single disc CD player" matched
 * "tillage", a trade-show display's "arch top header" matched "combine".
 * Detecting ag equipment out of a universe of office furniture, electronics
 * and random vehicles is a different, harder problem and needs either an
 * unambiguous multi-word phrase or a named ag-equipment manufacturer —
 * never a bare generic word.
 */
const EQUIPMENT_PHRASES =
  /\b(tractor|combine harvester|round baler|square baler|hay baler|disc harrow|field cultivator|skid[\s-]?steer|grain drill|air seeder|forage harvester|windrower|swather|manure spreader|grain cart|planter|cotton picker|silage chopper)\b/i

// Two brands deliberately excluded despite being real tractor makers:
// "Challenger" (AGCO's brand) collides with the Dodge Challenger, a car GSA
// plausibly auctions as seized/surplus; "Versatile" collides with the common
// English adjective and matched a stretcher chair, a microwave, and a
// dosimeter reader in testing ("versatile positioning", "versatile
// operation", ...). Both brands' equipment will usually also say "AGCO" or
// "tractor", already covered elsewhere in this pattern.
const AG_MAKES =
  /\b(john deere|kubota|case\s?ih|new holland|massey ferguson|fendt|claas|international harvester|allis[\s-]?chalmers|mccormick|deutz(?:-?fahr)?|same tractor|steiger|landini|valtra|kinze|great plains|vermeer|bush ?hog|land ?pride|krone|hesston|gleaner|agco)\b/i

export function isAgEquipment(text: string): boolean {
  // Pickup instructions routinely mention a "tractor trailer size truck",
  // which once let a printer lot through as farm equipment.
  const cleaned = text.replace(LOGISTICS_NOISE, " ")
  return EQUIPMENT_PHRASES.test(cleaned) || AG_MAKES.test(cleaned)
}

// Road trucks GSA titles as "tractor" or under a farm make: "Freightliner M916A3
// Truck Tractor", "International Harvester truck", Ford LT9000 semis.
const ROAD_TRUCK =
  /\b(truck tractor|semi|day cab|freightliner|kenworth|peterbilt|mack|western star|sterling|ford\s+(?:l|lt|ft|ln|lnt)\d{3,4}|international(?: harvester)?\s+4\d{3})\b/i
const TRUCK = /\btrucks?\b/i
// Not a farm machine even when a farm make is named ("Generator Set with John
// Deere Engine", "John Deere Motor Grader").
const NOT_FARM_MACHINE =
  /\b(generators?|generator set|engines?|cylinders?|parts|tires?|manuals?|motor grader|graders?|dozer|wheel loader|pump)\b/i

/**
 * True for a GSA lot that passed isAgEquipment but isn't a farm machine: road
 * trucks, generators, engines, graders. A lot named as a tractor is kept even
 * when it lists a bucket or a loader ("6410 Tractor with Grapple Loader and
 * Bucket"); only a truck tractor is dropped. Checked on the lot title only:
 * descriptions mention trucks in pickup instructions.
 */
export function isNonFarmLot(title: string): boolean {
  if (ROAD_TRUCK.test(title)) return true
  if (/\btractors?\b/i.test(title)) return false
  return TRUCK.test(title) || NOT_FARM_MACHINE.test(title)
}

/**
 * aucEndDt is a bare date ("2026-10-15") with no closing time anywhere in the
 * response. Read as-is it becomes midnight UTC, which is the previous evening
 * in the US, so the listing was hidden as ended while bidding was still open.
 * End of that day in US Central time is the earliest moment the lot is
 * certainly closed (GSA lots also extend on late bids), so it errs toward
 * showing a lot slightly too long rather than hiding a live one.
 */
export function endOfDayCentral(date: string | undefined): string | undefined {
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return date
  // 23:59:59 at UTC-6 (CST); if Chicago is on daylight time that day, UTC-5.
  const cst = new Date(`${date}T23:59:59-06:00`)
  const offset = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Chicago",
    timeZoneName: "shortOffset",
  })
    .formatToParts(cst)
    .find((part) => part.type === "timeZoneName")?.value
  return offset === "GMT-5" ? new Date(`${date}T23:59:59-05:00`).toISOString() : cst.toISOString()
}

/**
 * GSA has no hours or horsepower fields, but most equipment descriptions
 * state them in a few consistent shapes ("Hours: 2,321", "Hour meter reads:
 * 1,215", "3,121 total operating hours"). Phrases like "24 hours in advance"
 * in pickup instructions deliberately do not match.
 */
const HOURS_PATTERNS = [
  /\bhours?(?:\s+meter\s+reads?)?\s*[:=]\s*([\d,]+)/i,
  /\b([\d,]{2,})\+?\s+(?:total\s+)?operating\s+hours\b/i,
  /\bshowing\s+([\d,]{2,})\+?\s+hours\b/i,
  /\b([\d,]{2,})\+?\s+hours\s+(?:of\s+operation|on\s+the\s+(?:dash|meter|clock))\b/i,
]

const HORSEPOWER_PATTERNS = [
  /\bhorsepower\s*[:=]\s*(\d{2,4})/i,
  /\b(\d{2,4})\s+(?:gross\s+|net\s+|engine\s+)?(?:hp|horsepower)\b/i,
]

function firstMatch(patterns: RegExp[], text: string | undefined): string | undefined {
  if (!text) return undefined
  for (const pattern of patterns) {
    const match = pattern.exec(text)
    if (match) return match[1].replace(/,/g, "")
  }
  return undefined
}

export const extractHours = (text: string | undefined) => firstMatch(HOURS_PATTERNS, text)
export const extractHorsepower = (text: string | undefined) => firstMatch(HORSEPOWER_PATTERNS, text)

function numberText(value: unknown): string | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return String(value)
  return str(value)
}

function str(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined
  const trimmed = value.trim()
  return trimmed ? trimmed : undefined
}

/** GSA's lotInfo field is rich HTML (headings, lists), not plain text —
 *  stripped to text so it renders correctly through the rest of the pipeline,
 *  which treats description as plain text everywhere else. */
function stripHtml(value: string | undefined): string | undefined {
  if (!value) return undefined
  const text = value
    .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<\/(p|div|li|h[1-6])>/gi, "\n")
    .replace(/<li[^>]*>/gi, "- ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#\d+;/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{2,}/g, "\n")
    .trim()
  return text || undefined
}
