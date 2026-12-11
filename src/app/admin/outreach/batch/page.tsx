import { ArrowLeft } from "lucide-react"
import Link from "next/link"

import { OutreachBatch } from "@/components/admin/outreach-batch"
import { getActiveSubjectTestId, getOutreachContacts } from "@/lib/admin/queries"
import { CAMPAIGN_SEQUENCE, campaignState } from "@/lib/outreach/campaign-templates"
import { isFollowUpDue } from "@/lib/outreach/pipeline"
import { OUTREACH_STAGES } from "@/lib/outreach/templates"
import type { OutreachContact } from "@/types"

/** Which contacts each AI email type is for. Anything else isn't offered in a batch. */
const ELIGIBLE: Record<string, readonly string[]> = {
  first_contact: ["pending"],
  follow_up: ["contacted", "follow_up"],
  api_request: ["responded"],
  integration_followup: ["api_requested", "integration_pending"],
}

const CAMPAIGN = "campaign"

const TABS = [
  { id: CAMPAIGN, name: "Founding partner campaign" },
  ...OUTREACH_STAGES.map((stage) => ({ id: stage.id, name: `AI: ${stage.name}` })),
]

/** Emailed before the campaign existed, no reply yet: the campaign is their follow-up. */
const PRE_CAMPAIGN_WAITING: ReadonlyArray<OutreachContact["status"]> = ["contacted", "follow_up"]

/**
 * Companies due a campaign email, and which step each one is due. Never
 * emailed (and not opted out, bounced or complained) → Day 1; emailed before
 * the campaign started, no reply, follow-up due → Day 1 too (they've never
 * seen the founding partner offer); in the campaign with the next step due →
 * that step.
 */
function campaignBatch(contacts: OutreachContact[], now: Date) {
  const steps: Record<string, string> = {}
  const due: OutreachContact[] = []
  for (const contact of contacts) {
    if (!contact.contact_email || contact.opted_out_at || contact.email_problem) continue
    const state = campaignState(contact, now)
    if (state.kind === "active" && state.due) {
      steps[contact.id] = state.next.id
      due.push(contact)
    } else if (
      state.kind === "not_started" &&
      (contact.status === "pending" ||
        (PRE_CAMPAIGN_WAITING.includes(contact.status) &&
          Boolean(contact.follow_up_date && new Date(contact.follow_up_date) <= now)))
    ) {
      steps[contact.id] = CAMPAIGN_SEQUENCE[0].id
      due.push(contact)
    }
  }
  return { steps, due }
}

export default async function OutreachBatchPage(props: PageProps<"/admin/outreach/batch">) {
  const params = await props.searchParams
  const raw = Array.isArray(params.type) ? params.type[0] : params.type
  const type = raw && (raw === CAMPAIGN || raw in ELIGIBLE) ? raw : CAMPAIGN

  const now = new Date()
  const [all, subjectTestId] = await Promise.all([getOutreachContacts(), getActiveSubjectTestId()])

  let contacts: OutreachContact[]
  let campaignSteps: Record<string, string> | undefined
  if (type === CAMPAIGN) {
    const batch = campaignBatch(all, now)
    contacts = batch.due
    campaignSteps = batch.steps
  } else {
    contacts = all
      .filter(
        (contact) =>
          contact.contact_email &&
          !contact.opted_out_at &&
          !contact.email_problem &&
          ELIGIBLE[type].includes(contact.status)
      )
      // Follow-ups only make sense once the reminder date has come round.
      .filter((contact) => type !== "follow_up" || isFollowUpDue(contact, now))
  }

  return (
    <>
      <div className="flex flex-col gap-2">
        <Link
          href="/admin/outreach"
          className="inline-flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          Back to Outreach
        </Link>
        <h1 className="text-2xl font-semibold text-foreground">Batch email</h1>
        <p className="max-w-2xl text-sm text-muted-foreground">
          {type === CAMPAIGN
            ? "Every company due a founding partner campaign email: Day 1 for companies never emailed, and the next step for companies whose next email is due. Check the emails, then send them all with one confirmation."
            : "Pick companies, write all the drafts with AI at once, read and edit each one, then send the ones you approve with a single confirmation."}
        </p>
      </div>

      <nav aria-label="Email type" className="flex flex-wrap gap-1.5">
        {TABS.map((tab) => (
          <Link
            key={tab.id}
            href={`/admin/outreach/batch?type=${tab.id}`}
            aria-current={tab.id === type ? "page" : undefined}
            className={
              tab.id === type
                ? "rounded-full border border-primary bg-primary px-3 py-1 text-xs font-medium text-primary-foreground"
                : "rounded-full border border-border bg-background px-3 py-1 text-xs font-medium hover:bg-muted"
            }
          >
            {tab.name}
          </Link>
        ))}
      </nav>

      {/* Keyed on the type so switching resets the selection and drafts. */}
      <OutreachBatch
        key={type}
        stageId={type}
        contacts={contacts}
        campaignSteps={campaignSteps}
        subjectTestId={subjectTestId}
      />
    </>
  )
}
