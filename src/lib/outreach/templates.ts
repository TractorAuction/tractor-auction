import type { OutreachContact } from "@/types"

/**
 * Encodes OUTREACH_SOURCES.md (repo root). That document is the human-readable
 * source of truth; this file is what the generator actually reads.
 *
 * Two axes decide the email:
 *   - the ANGLE comes from the company's tier (what to lead with, what to ask for)
 *   - the STAGE comes from where they are in the pipeline (first contact, chase, etc.)
 */

export type OutreachAngleId =
  | "tier1_platform"
  | "regional"
  | "government"
  | "software_provider"
  | "marketplace"
  | "international"

export type OutreachAngle = {
  id: OutreachAngleId
  name: string
  /** What the opening should sell. */
  lead: string
  /** Default integration ask when the row has none. */
  defaultAsk: string
  /** Anything the writer must be careful about. */
  caution?: string
}

export const OUTREACH_ANGLES: Record<OutreachAngleId, OutreachAngle> = {
  tier1_platform: {
    id: "tier1_platform",
    name: "Tier 1 — large platform",
    lead:
      "Lead with one more place their listings can be found: people searching many " +
      "auction sources at once see their machines, and every click goes to their own " +
      "listing page. They likely already have a feed or API, so ask for that.",
    defaultAsk: "an official API or XML/JSON feed",
  },
  regional: {
    id: "regional",
    name: "Tier 2/3 — regional auctioneer",
    lead:
      "Lead with being findable beyond their own site: people searching across many " +
      "auctions in one place can find their listings too. They keep full control of " +
      "the auction and the buyer relationship, and it costs them nothing.",
    defaultAsk: "a CSV export, RSS feed, or manual submission through our Partner Center",
  },
  government: {
    id: "government",
    name: "Tier 4 — government / municipal",
    lead:
      "Lead with public visibility and transparency: surplus sales become findable in " +
      "one more place, and the data is already public.",
    defaultAsk: "a public API, RSS feed, or authorized data export",
  },
  software_provider: {
    id: "software_provider",
    name: "Tier 5 — auction software provider",
    lead:
      "Lead with leverage: one integration makes listings from every auction company " +
      "running on their software searchable on our site. Frame it as something they can " +
      "offer their own clients, not just a favour to us.",
    defaultAsk:
      "a partner API or white-label data feed covering their client auction companies",
  },
  marketplace: {
    id: "marketplace",
    name: "Tier 6 — mixed marketplace",
    lead:
      "Lead with the complementary slice: we are focused on auction inventory, which is " +
      "a subset of what they list. Position it as a data partnership or cross-listing " +
      "arrangement between adjacent products.",
    defaultAsk: "a data partnership or cross-listing arrangement",
    caution:
      "This company may be a competitor. Do not imply we will replace or outrank them, " +
      "and do not disclose our coverage or traffic figures.",
  },
  international: {
    id: "international",
    name: "Tier 7 — international",
    lead:
      "Lead with US visibility for inventory they already ship or sell internationally: " +
      "people in the US searching our site could find it. Keep it exploratory; this is " +
      "a Phase 2 conversation.",
    defaultAsk: "an international data feed or API covering US-relevant inventory",
  },
}

/** Tier number from the seed maps directly to an angle. */
const TIER_ANGLES: Record<number, OutreachAngleId> = {
  1: "tier1_platform",
  2: "regional",
  3: "regional",
  4: "government",
  5: "software_provider",
  6: "marketplace",
  7: "international",
}

/**
 * Falls back to name and field matching when tier is null — a contact added by
 * hand through the admin UI will not have one.
 */
export function resolveAngle(contact: OutreachContact): OutreachAngle {
  if (contact.tier && TIER_ANGLES[contact.tier]) {
    // HiBid sits in Tier 1 but the software-provider angle is worth far more.
    if (contact.tier === 1 && /hibid|auction flex/i.test(contact.company_name)) {
      return OUTREACH_ANGLES.software_provider
    }
    return OUTREACH_ANGLES[TIER_ANGLES[contact.tier]]
  }

  const haystack = [
    contact.company_name,
    contact.inventory_type,
    contact.geographic_coverage,
  ]
    .filter(Boolean)
    .join(" ")

  if (/software|platform|wavebid|bidjs|auction mobility|auction flex/i.test(haystack)) {
    return OUTREACH_ANGLES.software_provider
  }
  if (/gov|municipal|surplus|gsa/i.test(haystack)) return OUTREACH_ANGLES.government
  if (/marketplace/i.test(haystack)) return OUTREACH_ANGLES.marketplace

  return OUTREACH_ANGLES.regional
}

export type OutreachStage = {
  id: string
  name: string
  description: string
  brief: string
  /**
   * Cold stages: close on the Founding Partner signup link instead of asking
   * for a reply (the client's rule, Dec 12: it's free, so no one needs to talk
   * to us first). Later stages follow a reply, so they still ask for details.
   */
  signupCta?: boolean
}

/** Where they are in the pipeline. Chosen by the person sending. */
export const OUTREACH_STAGES: OutreachStage[] = [
  {
    id: "first_contact",
    name: "First contact",
    description: "Opening approach asking about feed or API access.",
    brief:
      "First contact. Introduce TractorAuction.com, make the value concrete for this " +
      "company, and mention the Founding Auction Partner offer. Say they can tell us " +
      "about the integration named below when they sign up. If they are not the right " +
      "person, ask them to forward the email to whoever handles partnerships.",
    signupCta: true,
  },
  {
    id: "follow_up",
    name: "Follow-up",
    description: "Polite nudge after no reply to the first email.",
    brief:
      "Short follow-up to a previous unanswered email. Be brief and low pressure, " +
      "restate the single strongest benefit and the Founding Auction Partner offer, and " +
      "ask them to forward it if someone else handles partnerships. Do not repeat the " +
      "whole pitch.",
    signupCta: true,
  },
  {
    id: "api_request",
    name: "Feed / API request",
    description: "They responded — ask for the technical details.",
    brief:
      "They have expressed interest. Ask for the specific technical details needed to " +
      "integrate: endpoint or feed URL, format, authentication, update frequency, and " +
      "any terms of use we must follow. Offer a short call if that is easier.",
  },
  {
    id: "integration_followup",
    name: "Integration follow-up",
    description: "Chasing feed details that were promised but not sent.",
    brief:
      "They agreed to share feed access but we have not received it. Politely check in, " +
      "confirm exactly what we are waiting on, and offer to work from whatever format is " +
      "easiest for them, including a CSV export or a shared sheet.",
  },
]

export function findStage(id: string) {
  return OUTREACH_STAGES.find((stage) => stage.id === id)
}

/** Facts about the prospect the model may use. Never invented. */
export function contactContext(contact: OutreachContact) {
  const angle = resolveAngle(contact)

  return [
    `Company: ${contact.company_name}`,
    contact.website_url ? `Website: ${contact.website_url}` : null,
    contact.contact_name ? `Contact name: ${contact.contact_name}` : null,
    contact.geographic_coverage ? `Coverage: ${contact.geographic_coverage}` : null,
    contact.inventory_type ? `Inventory: ${contact.inventory_type}` : null,
    contact.tier ? `Priority tier: ${contact.tier} (${angle.name})` : null,
    `Integration to request: ${contact.integration_request ?? angle.defaultAsk}`,
    contact.existing_api_info ? `Known feed/API info: ${contact.existing_api_info}` : null,
    contact.notes ? `Internal notes: ${contact.notes}` : null,
    `Current pipeline status: ${contact.status}`,
  ]
    .filter(Boolean)
    .join("\n")
}
