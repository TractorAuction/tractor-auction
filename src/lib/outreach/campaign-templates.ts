import type { OutreachContact } from "@/types"

/**
 * The Founding Auction Partner campaign, written by the client (docs:
 * "TractorAuction Outreach for Rony", see docs/OUTREACH_CAMPAIGN_TASKS.md).
 *
 * These are sent as written, not rewritten by the AI drafter: the copy is the
 * client's own and is signed by Troy Dunn in the first person. Only the merge
 * fields change. Edit the wording here, not in the prompt in generate-email.ts.
 *
 * Plain text. Lines starting with "• " become a bulleted list in the HTML
 * version (see email-render.ts). The greeting line is ours; the client's
 * recommended drafts had none, and their brief asks for names to be verified.
 */

/** "Our first 25 Founding Auction Partners". Also enforced in migration 0013. */
export const FOUNDING_PARTNER_LIMIT = 25

export type CampaignTemplate = {
  id: string
  /** Name from the client's document. */
  name: string
  /** Day in the send order. Templates without one are optional extras. */
  day?: number
  subject: string
  body: string
  /** FOMO 1/2 say the company isn't listed; only true if that's been checked. */
  requiresUnlisted?: boolean
  /** Not for auctioneers (e.g. the software vendor pitch): no Founding Partner link under the signature. */
  noPartnerLink?: boolean
  /** Footer "why you're getting this" reason, when "runs public equipment auctions" doesn't fit. */
  footerReason?: string
}

const SIGNATURE = "Troy Dunn\nFounder | TractorAuction.com"
const GREETING_PLACEHOLDER = "Hi [First Name],"

function letter(lines: string[]): string {
  return [GREETING_PLACEHOLDER, "", ...lines, "", SIGNATURE].join("\n")
}

/**
 * The call to action: a line starting with "→ " becomes the link to the
 * partner signup page in the sent email (see email-render.ts). The offer is
 * free, so the emails point to signing up, not to replying or a call.
 */
export const CTA_PREFIX = "→ "

/**
 * White-glove setup (Dec 12): most small auctioneers have no API, so every
 * email says a spreadsheet is enough and we do the setup.
 */
const SETUP_LINE = "No API? No problem. Just send us a spreadsheet of your listings and we'll set everything up for you."
const CTA = (label: string) => `${CTA_PREFIX}${label}`

const OFFER_LIST = [
  "• FREE LEADS FOREVER",
  "• FREE auction listings",
  "• Three months of FREE Featured Listings",
]

export const CAMPAIGN_TEMPLATES: CampaignTemplate[] = [
  {
    id: "revised_1",
    name: "Revised 1",
    day: 1,
    subject: "FREE LEADS FOREVER for [Company Name]?",
    body: letter([
      "How much would your company typically pay for a new source of qualified buyers?",
      "",
      "How does FREE sound? Better yet, how does FREE FOREVER sound?",
      "",
      "We're building TractorAuction.com to become the world's leading AI-powered search engine exclusively dedicated to tractor auctions.",
      "",
      "Think of us as the Google of Tractor Auctions!",
      "",
      "We help buyers find the tractors they're looking for and send them directly to your website to register and bid. You keep the customers, the transactions and the revenue.",
      "",
      "To celebrate our launch, we're offering our first 25 Founding Auction Partners:",
      "",
      ...OFFER_LIST,
      "• Zero commissions on your sales",
      "",
      "I'd love for [Company Name] to claim one of those 25 spots.",
      "",
      SETUP_LINE,
      "",
      "Ready to claim your free leads?",
      "",
      CTA("Click here to become a Founding Partner."),
    ]),
  },
  {
    id: "fomo_2",
    name: "FOMO 2",
    day: 4,
    requiresUnlisted: true,
    subject: "Why isn't [Company Name] listed on TractorAuction.com?",
    body: letter([
      "The way people search for tractors going to auction is changing, and TractorAuction.com intends to lead that change.",
      "",
      "We're building an AI-powered tractor auction search engine that brings listings from multiple auction companies into one search.",
      "",
      "But I noticed something.",
      "",
      "[Company Name] isn't listed!",
      "",
      "Why not? It's FREE!",
      "",
      "In fact, if you become one of our first 25 Founding Auction Partners, we'll give you FREE LEADS FOREVER, plus three months of FREE Featured Listings.",
      "",
      "No commissions. No cost per lead. We send buyers directly to YOUR website.",
      "",
      "Don't let your competitors be the only ones benefiting from this new marketing channel.",
      "",
      "Getting listed is free. " + SETUP_LINE,
      "",
      CTA("Click here to claim your Founding Partner spot."),
    ]),
  },
  {
    id: "fomo_1",
    name: "FOMO 1",
    day: 8,
    requiresUnlisted: true,
    subject: "How many tractor buyers are you missing?",
    body: letter([
      "Every day, potential tractor buyers are searching the internet for tractors going to auction.",
      "",
      "Will they find yours?",
      "",
      "TractorAuction.com is an AI-powered search engine designed to help people searching for tractors connect directly with auction companies.",
      "",
      "Think of us as the Google of Tractor Auctions!",
      "",
      "Unfortunately, [Company Name] isn't currently listed, which means buyers using our platform could be discovering your competitors' auctions instead of yours.",
      "",
      "Why miss out when it's FREE?",
      "",
      "We're offering our first 25 Founding Auction Partners:",
      "",
      ...OFFER_LIST,
      "• ZERO sales commissions",
      "",
      "You sell the tractors. We send you the buyers.",
      "",
      SETUP_LINE,
      "",
      "Ready to start receiving free leads?",
      "",
      CTA("Click here to become a Founding Partner."),
    ]),
  },
  {
    id: "revised_4",
    name: "Revised 4",
    day: 14,
    subject: "A personal invitation to become a Founding Auction Partner",
    body: letter([
      "When I acquired TractorAuction.com, I saw an opportunity to build something that could benefit the entire tractor auction industry.",
      "",
      "One destination. Countless tractor auctions. Intelligent search. More opportunities for buyers and sellers to find each other.",
      "",
      "We have no desire to compete with auction companies. In fact, your success is essential to ours.",
      "",
      "You conduct the auctions. We help people discover them.",
      "",
      "I'm personally inviting [Company Name] to become one of our first 25 Founding Auction Partners and secure FREE LEADS FOREVER, plus three months of complimentary Featured Listings.",
      "",
      "I believe the companies that join us early will be glad they did.",
      "",
      "Claiming your spot is free. " + SETUP_LINE,
      "",
      CTA("Click here to become a Founding Partner."),
    ]),
  },
  {
    id: "fomo_3",
    name: "FOMO 3",
    day: 21,
    subject: "FREE LEADS FOREVER. Will you be one of the 25?",
    body: letter([
      "We're making an offer to 25 tractor auction companies that we don't intend to make available to everyone.",
      "",
      "FREE LEADS FOREVER.",
      "",
      "As we build TractorAuction.com into the world's leading AI-powered tractor auction search engine, we're rewarding our first 25 Founding Auction Partners with permanent free buyer referrals and three months of FREE Featured Listings.",
      "",
      "Think of us as the Google of Tractor Auctions!",
      "",
      "When buyers find your listings through us, we send them to your website without charging you for the referral.",
      "",
      "I'd love for [Company Name] to be one of the 25 companies that never has to pay us for a lead.",
      "",
      SETUP_LINE,
      "",
      "Ready to be one of the 25?",
      "",
      CTA("Click here to claim your FREE LEADS FOREVER."),
    ]),
  },
  // Partnership pitch for auction software companies (Wavebid, BidJS, HiBid...):
  // one deal can bring many auctioneers. It needs a conversation, so unlike the
  // auctioneer emails it asks for a reply.
  {
    id: "software_partner",
    name: "Software partner pitch",
    noPartnerLink: true,
    footerReason: "makes software for auction companies",
    subject: "Free buyer traffic for your auctioneers: add TractorAuction.com as a marketplace",
    body: letter([
      "I'm Troy Dunn, founder of TractorAuction.com, an AI-powered search engine built just for tractor and farm equipment auctions. Buyers search one place, and we send them straight to the auctioneer's own site to register and bid. We never take bids, commissions or customers.",
      "",
      "Your platform powers auctions for many of the companies we'd love to list. Rather than asking each of them for a feed, I'd like to propose a simple partnership:",
      "",
      "• Your auctioneers opt in to have their equipment lots appear on TractorAuction.com",
      "• We send buyers back to their catalog on your platform, with every click tracked and reported",
      "• It's free for you and for them. Our first 25 partners also get free leads forever and 3 months of free Featured Listings",
      "",
      "On the technical side, we can work from whatever you already have: an API, an XML or RSS catalog feed, or a scheduled CSV export.",
      "",
      "For you, it's a feature to offer your auctioneers: more bidders, at no cost.",
      "",
      "Would you be open to it? If someone else handles partnerships or integrations, I'd appreciate it if you passed this along.",
    ]),
  },
  // Approved by the client but not in the send order.
  {
    id: "revised_2",
    name: "Revised 2",
    subject: "You sell the tractors. We'll send you the buyers.",
    body: letter([
      "Every day, prospective tractor buyers are searching the internet, visiting multiple auction websites and trying to find exactly what they're looking for.",
      "",
      "We're building a better way.",
      "",
      "TractorAuction.com is bringing tractor auctions together into one powerful, AI-driven search destination.",
      "",
      "Think of us as the Google of Tractor Auctions!",
      "",
      "We're a new customer acquisition channel for auction companies like yours. You continue to run the auction.",
      "",
      "And for our first 25 Founding Auction Partners, those leads will be FREE FOREVER.",
      "",
      "No commissions. No lead fees. No catch.",
      "",
      "Plus, we'll give you three months of complimentary Featured Listings.",
      "",
      SETUP_LINE,
      "",
      "Want to reserve a spot for [Company Name]?",
      "",
      CTA("Click here to become a Founding Partner."),
    ]),
  },
  {
    id: "revised_3",
    name: "Revised 3",
    subject: "Will tractor buyers find YOUR auctions?",
    body: letter([
      "Imagine a prospective buyer searching for a specific tractor and instantly discovering matching tractors available at auction.",
      "",
      "That's the experience we're building at TractorAuction.com.",
      "",
      "Our AI-powered search helps prospective buyers discover listings and go directly to the auction company's website.",
      "",
      "We want [Company Name] to be among the companies those buyers discover.",
      "",
      "Our first 25 Founding Auction Partners will receive FREE LEADS FOREVER, along with three months of FREE Featured Listings.",
      "",
      "Signing up is free. " + SETUP_LINE,
      "",
      "Ready to get your auctions in front of more buyers?",
      "",
      CTA("Click here to become a Founding Partner."),
    ]),
  },
  {
    id: "revised_5",
    name: "Revised 5",
    subject: "One last invitation: FREE LEADS FOREVER",
    body: letter([
      "I wanted to reach out one last time before we wrap up this round of invitations to become a Founding Auction Partner of TractorAuction.com.",
      "",
      "We're offering our first 25 auction partners something most marketing departments would love to have:",
      "",
      "Buyer referrals with zero cost per lead.",
      "",
      ...OFFER_LIST,
      "• No sales commissions",
      "• Buyers directed straight to your website",
      "",
      "I'd hate for [Company Name] to miss the opportunity simply because my emails didn't reach the right person.",
      "",
      "If someone else on your marketing or leadership team handles opportunities like this, please forward this email to them.",
      "",
      SETUP_LINE,
      "",
      "Ready to claim your spot?",
      "",
      CTA("Click here to become a Founding Partner."),
      "",
      "Thank you!",
    ]),
  },
]

/** The five emails in the client's send order, Day 1 to Day 21. */
export const CAMPAIGN_SEQUENCE = CAMPAIGN_TEMPLATES.filter((template) => template.day)

export function findCampaignTemplate(id: string) {
  return CAMPAIGN_TEMPLATES.find((template) => template.id === id)
}

/** Days until the next email in the send order; a week after the last one. */
export function daysUntilNextStep(template: CampaignTemplate): number {
  if (!template.day) return 7
  const next = CAMPAIGN_SEQUENCE.find((step) => step.day! > template.day!)
  return next ? next.day! - template.day : 7
}

export function isSequenceStep(template: CampaignTemplate) {
  return Boolean(template.day)
}

export function isLastSequenceStep(template: CampaignTemplate) {
  return template.id === CAMPAIGN_SEQUENCE[CAMPAIGN_SEQUENCE.length - 1].id
}

/** The step after `lastStepId`; the first step when nothing has been sent. */
export function nextSequenceStep(lastStepId?: string): CampaignTemplate | undefined {
  if (!lastStepId) return CAMPAIGN_SEQUENCE[0]
  const index = CAMPAIGN_SEQUENCE.findIndex((step) => step.id === lastStepId)
  return index === -1 ? undefined : CAMPAIGN_SEQUENCE[index + 1]
}

/** Statuses in which the campaign keeps going. Anything else means they replied or it's closed. */
const WAITING_STATUSES: ReadonlyArray<OutreachContact["status"]> = ["contacted", "follow_up"]

export type CampaignState =
  | { kind: "not_started" }
  | {
      kind: "active"
      next: CampaignTemplate
      /** 1-based position of `next` in the sequence. */
      stepNumber: number
      due: boolean
    }
  | { kind: "completed" }
  | { kind: "stopped"; reason: "manual" | "opted_out" | "bounced" | "complained" | "status" }

/**
 * Where a company is in the founding partner campaign. Derived, not stored:
 * a reply (status moved on) or an opt-out stops it with no extra bookkeeping,
 * and follow_up_date is the due date, so editing that date reschedules it.
 */
export function campaignState(
  contact: Pick<
    OutreachContact,
    | "status"
    | "follow_up_date"
    | "opted_out_at"
    | "email_problem"
    | "campaign_last_step"
    | "campaign_stopped_at"
    | "campaign_stop_reason"
  >,
  now = new Date()
): CampaignState {
  if (!contact.campaign_last_step) return { kind: "not_started" }
  if (contact.opted_out_at) return { kind: "stopped", reason: "opted_out" }
  if (contact.email_problem) return { kind: "stopped", reason: contact.email_problem }
  if (contact.campaign_stop_reason === "completed") return { kind: "completed" }
  if (contact.campaign_stopped_at) return { kind: "stopped", reason: "manual" }
  if (!WAITING_STATUSES.includes(contact.status)) return { kind: "stopped", reason: "status" }

  const next = nextSequenceStep(contact.campaign_last_step)
  if (!next) return { kind: "completed" }

  return {
    kind: "active",
    next,
    stepNumber: CAMPAIGN_SEQUENCE.indexOf(next) + 1,
    due: Boolean(contact.follow_up_date && new Date(contact.follow_up_date) <= now),
  }
}

/** The email to preselect in the composer, if the campaign has an obvious next one. */
export function suggestedCampaignTemplate(contact: Parameters<typeof campaignState>[0]) {
  const state = campaignState(contact)
  if (state.kind === "active") return state.next
  if (state.kind === "not_started" && contact.status === "pending") return CAMPAIGN_SEQUENCE[0]
  return undefined
}

// Role inboxes and team names aren't a person to greet.
const NOT_A_NAME =
  /\b(team|department|dept|sales|marketing|info|office|support|admin|partnerships?|auctions?|inc|llc|co)\b/i

/**
 * "Jane Smith" → "Jane". Returns undefined when there's no usable first name;
 * the merge then greets with "Hi there," (see mergeCampaignTemplate).
 */
export function firstNameOf(contactName?: string): string | undefined {
  const name = contactName?.trim()
  if (!name || NOT_A_NAME.test(name)) return undefined
  const first = name
    .replace(/^(mr|mrs|ms|miss|dr)\.?\s+/i, "")
    .split(/[\s,]+/)[0]
  return first && /^[\p{L}][\p{L}'-]*$/u.test(first) ? first : undefined
}

export function mergeCampaignTemplate(
  template: CampaignTemplate,
  contact: Pick<OutreachContact, "company_name" | "contact_name">
) {
  const firstName = firstNameOf(contact.contact_name)
  const fill = (text: string) => {
    let out = text.replaceAll("[Company Name]", contact.company_name)
    // No name we can trust (shared inbox, team name, nothing saved): a neutral
    // greeting beats a wrong name. Any other [First Name] still blocks the send.
    out = firstName
      ? out.replaceAll("[First Name]", firstName)
      : out.replaceAll(GREETING_PLACEHOLDER, "Hi there,")
    return out
  }
  return { subject: fill(template.subject), body: fill(template.body), firstName }
}

/** Any "[Something]" left in the text: an unfilled merge field. */
const PLACEHOLDER = /\[[^\]\n]{1,40}\]/

export function findUnfilledPlaceholder(...texts: string[]): string | undefined {
  for (const text of texts) {
    const match = text.match(PLACEHOLDER)
    if (match) return match[0]
  }
  return undefined
}
