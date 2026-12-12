import {
  type CampaignTemplate,
  findCampaignTemplate,
  mergeCampaignTemplate,
} from "@/lib/outreach/campaign-templates"
import type { OutreachContact } from "@/types"

/**
 * Subject line tests from the client's brief. Each one pits a challenger
 * subject against the template's own subject ("control") on the Day 1 email,
 * the one whose subject decides whether the campaign gets opened at all.
 * One test runs at a time, chosen on the outreach page.
 */
export type SubjectTest = {
  id: string
  label: string
  /** The campaign email whose subject is being tested. */
  templateId: string
  /** The challenger subject. */
  subject: string
}

export const SUBJECT_TESTS: SubjectTest[] = [
  {
    id: "positioning",
    label: "Positioning",
    templateId: "revised_1",
    subject: "The Google of Tractor Auctions",
  },
  {
    id: "exclusivity",
    label: "Exclusivity",
    templateId: "revised_1",
    subject: "25 auction companies. FREE LEADS FOREVER.",
  },
  {
    // Client's idea (Dec 12): our name in the subject may mean more than theirs.
    id: "brand",
    label: "Our name",
    templateId: "revised_1",
    subject: "FREE LEADS FOREVER from TractorAuction.com!",
  },
]

export type SubjectArm = "control" | "variant"

export function findSubjectTest(id?: string | null) {
  return id ? SUBJECT_TESTS.find((test) => test.id === id) : undefined
}

/**
 * Which arm a company is in. Stable per company and test, so reopening the
 * composer never flips it, and roughly half go each way.
 */
export function assignArm(contactId: string, testId: string): SubjectArm {
  // FNV-1a, then a murmur3 finaliser. FNV's low bit alone is just the parity
  // of the odd character codes, so without the mix every test would split
  // companies the same way.
  let hash = 0x811c9dc5
  for (const char of `${testId}:${contactId}`) {
    hash ^= char.charCodeAt(0)
    hash = Math.imul(hash, 0x01000193)
  }
  hash ^= hash >>> 16
  hash = Math.imul(hash, 0x85ebca6b)
  hash ^= hash >>> 13
  hash = Math.imul(hash, 0xc2b2ae35)
  hash ^= hash >>> 16
  return (hash >>> 0) % 2 === 0 ? "control" : "variant"
}

/** The merged subject a company should get in a given arm. */
export function subjectForArm(
  test: SubjectTest,
  arm: SubjectArm,
  contact: Pick<OutreachContact, "company_name" | "contact_name">
): string {
  const template = findCampaignTemplate(test.templateId)
  if (!template) return test.subject
  const subject = arm === "control" ? template.subject : test.subject
  return mergeCampaignTemplate({ ...template, subject }, contact).subject
}

/**
 * A campaign email for one company, exactly as the composer and the batch
 * both build it: merged template, with the company's subject-test subject
 * when a test is running on that template.
 */
export function campaignDraft(
  template: CampaignTemplate,
  contact: Pick<OutreachContact, "id" | "company_name" | "contact_name">,
  subjectTestId?: string | null
) {
  const merged = mergeCampaignTemplate(template, contact)
  const test = findSubjectTest(subjectTestId)
  if (test && test.templateId === template.id) {
    return { ...merged, subject: subjectForArm(test, assignArm(contact.id, test.id), contact) }
  }
  return merged
}

/** Statuses that mean the company wrote back (a "no" is still a reply). */
export const REPLIED_STATUSES: ReadonlyArray<OutreachContact["status"]> = [
  "responded",
  "api_requested",
  "api_received",
  "integration_pending",
  "integrated",
  "declined",
]

/** Below this many sends per arm, a difference in reply rate means little. */
export const MIN_SENDS_PER_ARM = 20
