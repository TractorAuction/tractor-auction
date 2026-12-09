"use client"

import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  CircleStop,
  FileText,
  Loader2,
  Send,
  SkipForward,
  Sparkles,
  X,
} from "lucide-react"
import { useRouter } from "next/navigation"
import { useEffect, useState } from "react"

import { skipCampaignStep, stopCampaign } from "@/app/admin/actions"
import { Button } from "@/components/ui/button"
import {
  CAMPAIGN_SEQUENCE,
  CAMPAIGN_TEMPLATES,
  type CampaignState,
  type CampaignTemplate,
  campaignState,
  daysUntilNextStep,
  findUnfilledPlaceholder,
  isLastSequenceStep,
  isSequenceStep,
  mergeCampaignTemplate,
  suggestedCampaignTemplate,
} from "@/lib/outreach/campaign-templates"
import { suggestedEmailStage } from "@/lib/outreach/pipeline"
import type { ListingPresence } from "@/lib/outreach/listing-presence"
import { assignArm, findSubjectTest, subjectForArm } from "@/lib/outreach/subject-tests"
import { OUTREACH_STAGES, findStage, resolveAngle } from "@/lib/outreach/templates"
import { cn } from "@/lib/utils"
import type { OutreachContact } from "@/types"

const fieldClass =
  "w-full rounded-lg border border-border bg-background px-2.5 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"

function pillClass(active: boolean) {
  return cn(
    "rounded-full border px-3 py-1 text-xs font-medium transition-colors pointer-coarse:min-h-11",
    active
      ? "border-primary bg-primary text-primary-foreground"
      : "border-border bg-background text-foreground hover:bg-muted"
  )
}

type Mode = "campaign" | "ai"

type PresenceView = ListingPresence | "checking" | "error"

const SIGNAL_TEXT = { source: "its feed", website: "its website", name: "its name" } as const

/** "Listed: 12 live listings (matched by its website)" or "Not listed (checked …)". */
function ListingStatus({ presence, companyName }: { presence: PresenceView; companyName: string }) {
  if (presence === "checking") {
    return (
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Loader2 className="size-3 animate-spin" />
        Checking whether {companyName} is listed on the site…
      </p>
    )
  }
  if (presence === "error") {
    return <p className="text-xs text-destructive">Couldn&apos;t check whether {companyName} is listed.</p>
  }
  if (presence.listed) {
    return (
      <p className="text-xs font-medium text-primary">
        Listed: {presence.count} live listing{presence.count === 1 ? "" : "s"} on the site (matched by{" "}
        {presence.matchedBy.map((signal) => SIGNAL_TEXT[signal]).join(", ")}).
      </p>
    )
  }
  return (
    <p className="text-xs text-muted-foreground">
      Not listed on the site (checked by {presence.checked.map((signal) => SIGNAL_TEXT[signal]).join(", ")}
      {presence.checked.length === 1 ? "; add their website in Details for a surer check" : ""}).
    </p>
  )
}

const STOPPED_TEXT = {
  manual: "Campaign stopped by hand. Sending any campaign email restarts it.",
  opted_out: "Campaign stopped: they opted out.",
  bounced: "Campaign stopped: the email address bounced. Put a working address in Details to continue.",
  complained: "Campaign stopped: they marked our email as spam.",
  status: "Campaign stopped: they replied or the company has moved on in the pipeline.",
} as const

/** One line on where this company is in the campaign, with skip / stop. */
function CampaignProgress({ contact, state }: { contact: OutreachContact; state: CampaignState }) {
  if (state.kind === "not_started") {
    return (
      <p className="text-xs text-muted-foreground">
        Not in the campaign yet. Sending Day 1 starts it; each send schedules the next email.
      </p>
    )
  }
  if (state.kind === "completed") {
    return <p className="text-xs text-muted-foreground">All {CAMPAIGN_SEQUENCE.length} campaign emails sent.</p>
  }
  if (state.kind === "stopped") {
    return <p className="text-xs text-muted-foreground">{STOPPED_TEXT[state.reason]}</p>
  }

  const dueText = state.due
    ? "due now"
    : contact.follow_up_date
      ? `due ${new Date(contact.follow_up_date).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`
      : "not scheduled"

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
      <span className={cn("font-medium", state.due ? "text-amber-700 dark:text-amber-400" : "text-foreground")}>
        Step {state.stepNumber} of {CAMPAIGN_SEQUENCE.length}: Day {state.next.day} · {state.next.name}, {dueText}
      </span>
      <form action={skipCampaignStep}>
        <input type="hidden" name="id" value={contact.id} />
        <input type="hidden" name="step" value={state.next.id} />
        <button type="submit" className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground hover:underline">
          <SkipForward className="size-3" />
          Skip this step
        </button>
      </form>
      <form action={stopCampaign}>
        <input type="hidden" name="id" value={contact.id} />
        <button type="submit" className="inline-flex items-center gap-1 text-muted-foreground hover:text-destructive hover:underline">
          <CircleStop className="size-3" />
          Stop campaign
        </button>
      </form>
    </div>
  )
}

/**
 * Pick → review → confirm → send. Two ways to get a draft: the client's
 * founding-partner campaign emails (fixed copy, merge fields filled in) or an
 * AI draft for the later pipeline stages. Sending takes two clicks on purpose:
 * an outreach email can't be unsent, and the second click shows exactly where
 * it is going.
 */
export function OutreachComposer({
  contact,
  subjectTestId,
  onClose,
}: {
  contact: OutreachContact
  /** The subject line test running now, if any (chosen on the outreach page). */
  subjectTestId?: string | null
  onClose: () => void
}) {
  const router = useRouter()
  const subjectTest = findSubjectTest(subjectTestId)

  /** A campaign email for this company, with its test-arm subject if one applies. */
  function draftFor(next: CampaignTemplate) {
    const merged = mergeCampaignTemplate(next, contact)
    if (subjectTest && subjectTest.templateId === next.id) {
      const arm = assignArm(contact.id, subjectTest.id)
      return { ...merged, subject: subjectForArm(subjectTest, arm, contact) }
    }
    return merged
  }
  const aiStage = suggestedEmailStage(contact.status)
  const campaign = campaignState(contact)
  const campaignFits =
    campaign.kind === "active" || aiStage === "first_contact" || aiStage === "follow_up"
  const initialTemplate = suggestedCampaignTemplate(contact)
  const lastIndex = CAMPAIGN_SEQUENCE.findIndex((step) => step.id === contact.campaign_last_step)
  const sentSteps = new Set(CAMPAIGN_SEQUENCE.slice(0, lastIndex + 1).map((step) => step.id))

  const [mode, setMode] = useState<Mode>(campaignFits ? "campaign" : "ai")
  const [template, setTemplate] = useState<CampaignTemplate | undefined>(
    campaignFits ? initialTemplate : undefined
  )
  const [stageId, setStageId] = useState(aiStage)
  const [subject, setSubject] = useState(() =>
    campaignFits && initialTemplate ? draftFor(initialTemplate).subject : ""
  )
  const [body, setBody] = useState(() =>
    campaignFits && initialTemplate ? draftFor(initialTemplate).body : ""
  )
  const [to, setTo] = useState(contact.contact_email ?? "")
  const [busy, setBusy] = useState<"draft" | "send" | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sentFollowUpDays, setSentFollowUpDays] = useState<number | null>(null)
  const [warning, setWarning] = useState<string | null>(null)

  const angle = resolveAngle(contact)
  const stage = findStage(stageId)
  const hasDraft = Boolean(subject || body)
  const unfilled = findUnfilledPlaceholder(subject, body)
  // Opted out, hard-bounced or complained: the server refuses this address either way.
  const optedOut = Boolean(contact.opted_out_at || contact.email_problem)

  // Live listing check, for the "Listed / Not listed" line and FOMO 1/2.
  const [presence, setPresence] = useState<PresenceView>("checking")
  useEffect(() => {
    let cancelled = false
    fetch(`/api/outreach/listing-status?contactId=${encodeURIComponent(contact.id)}`)
      .then((response) => response.json())
      .then((payload) => {
        if (!cancelled) setPresence(payload.error ? "error" : (payload.data as ListingPresence))
      })
      .catch(() => {
        if (!cancelled) setPresence("error")
      })
    return () => {
      cancelled = true
    }
  }, [contact.id])
  const listedState =
    presence === "checking" || presence === "error" ? presence : presence.listed ? "listed" : "not_listed"
  // The server enforces this too; here it just keeps the button honest.
  const blockedByListing = Boolean(template?.requiresUnlisted && mode === "campaign" && listedState !== "not_listed")
  const followUpDays = mode === "campaign" && template ? daysUntilNextStep(template) : 7

  function clearDraft() {
    setSubject("")
    setBody("")
    setConfirming(false)
    setError(null)
  }

  function switchMode(next: Mode) {
    if (next === mode) return
    setMode(next)
    setTemplate(undefined)
    clearDraft()
  }

  function applyTemplate(next: CampaignTemplate) {
    const merged = draftFor(next)
    setTemplate(next)
    setSubject(merged.subject)
    setBody(merged.body)
    setConfirming(false)
    setError(null)
  }

  async function draft() {
    setBusy("draft")
    setError(null)
    setConfirming(false)
    try {
      const response = await fetch("/api/outreach/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contactId: contact.id, stageId }),
      })
      const payload = await response.json()
      if (payload.error) throw new Error(payload.error)
      setSubject(payload.data.subject)
      setBody(payload.data.body)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Failed to draft email")
    } finally {
      setBusy(null)
    }
  }

  async function send() {
    setBusy("send")
    setError(null)
    try {
      const response = await fetch("/api/outreach/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contactId: contact.id,
          to: to.trim(),
          subject,
          body,
          followUpDays,
          templateId: mode === "campaign" ? template?.id : undefined,
          aiStage: mode === "ai" ? stageId : undefined,
        }),
      })
      const payload = await response.json()
      if (payload.error) throw new Error(payload.error)
      setWarning(payload.warning ?? null)
      setSentFollowUpDays(payload.data?.followUpDays ?? followUpDays)
      // The row's status and follow-up date changed server side.
      router.refresh()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Failed to send email")
    } finally {
      setBusy(null)
      setConfirming(false)
    }
  }

  function requestSend() {
    if (!to.trim()) {
      setError("Add a recipient address first.")
      return
    }
    if (!subject.trim() || !body.trim()) {
      setError("The subject and body can't be empty.")
      return
    }
    if (unfilled) {
      setError(`Replace ${unfilled} before sending.`)
      return
    }
    setError(null)
    setConfirming(true)
  }

  if (sentFollowUpDays !== null) {
    return (
      <div className="flex items-start justify-between gap-3 rounded-lg border border-primary/30 bg-primary/5 p-3">
        <div className="flex items-start gap-2 text-sm">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" />
          <div>
            <p className="font-medium text-foreground">Sent to {to}</p>
            <p className="text-xs text-muted-foreground">
              {mode === "campaign" && template && isSequenceStep(template)
                ? isLastSequenceStep(template)
                  ? `That was the last campaign email. Check back in ${sentFollowUpDays} days; mark them No response if they haven't replied.`
                  : `Campaign moved on. The next email is due in ${sentFollowUpDays} days.`
                : `A follow-up reminder is set for ${sentFollowUpDays} days from now.`}
            </p>
            {warning && <p className="text-xs text-amber-700 dark:text-amber-400">{warning}</p>}
          </div>
        </div>
        <Button size="sm" variant="ghost" onClick={onClose}>
          Done
        </Button>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border bg-muted/30 p-3 sm:p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold text-foreground">
          Email {contact.company_name}
        </span>
        <button
          type="button"
          onClick={onClose}
          className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
          aria-label="Close email composer"
        >
          <X className="size-4" />
        </button>
      </div>

      {optedOut && (
        <p className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-foreground">
          <Ban className="mt-0.5 size-4 shrink-0 text-destructive" />
          {contact.contact_email ?? "This address"}{" "}
          {contact.opted_out_at
            ? "opted out of outreach email. Sending to it is blocked."
            : contact.email_problem === "bounced"
              ? "bounced (it doesn't exist). Put a working address in Details to email this company again."
              : "marked our email as spam. Sending to it is blocked."}
        </p>
      )}

      {/* Step 1: which email */}
      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-medium text-muted-foreground">1. Choose the email</span>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Email source">
          <button type="button" onClick={() => switchMode("campaign")} aria-pressed={mode === "campaign"} className={pillClass(mode === "campaign")}>
            <FileText className="mr-1 inline size-3.5" />
            Founding partner campaign
          </button>
          <button type="button" onClick={() => switchMode("ai")} aria-pressed={mode === "ai"} className={pillClass(mode === "ai")}>
            <Sparkles className="mr-1 inline size-3.5" />
            AI draft
          </button>
        </div>

        {mode === "campaign" ? (
          <>
            <CampaignProgress contact={contact} state={campaign} />
            <div className="flex flex-wrap gap-1.5">
              {CAMPAIGN_SEQUENCE.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => applyTemplate(option)}
                  aria-pressed={option.id === template?.id}
                  className={pillClass(option.id === template?.id)}
                  title={sentSteps.has(option.id) ? "Already sent or skipped" : undefined}
                >
                  {sentSteps.has(option.id) && <CheckCircle2 className="mr-1 inline size-3.5" />}
                  Day {option.day} · {option.name}
                </button>
              ))}
            </div>
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              Other approved drafts:
              <select
                value={template && !template.day ? template.id : ""}
                onChange={(event) => {
                  const picked = CAMPAIGN_TEMPLATES.find((option) => option.id === event.target.value)
                  if (picked) applyTemplate(picked)
                }}
                className="h-8 rounded-lg border border-border bg-background px-2 text-xs"
              >
                <option value="">Choose…</option>
                {CAMPAIGN_TEMPLATES.filter((option) => !option.day).map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.name}: {option.subject}
                  </option>
                ))}
              </select>
            </label>
            <p className="text-xs text-muted-foreground">
              The client&apos;s wording, signed by Troy Dunn. Only the name and company are filled in.
            </p>
            {subjectTest && template?.id === subjectTest.templateId && (
              <p className="text-xs text-muted-foreground">
                Subject test running ({subjectTest.label}): this company gets the{" "}
                <span className="font-medium text-foreground">
                  {assignArm(contact.id, subjectTest.id) === "variant" ? "test subject" : "original subject"}
                </span>
                . Editing the subject takes this email out of the test.
              </p>
            )}
            <ListingStatus presence={presence} companyName={contact.company_name} />
            {template?.requiresUnlisted && listedState !== "not_listed" && (
              <p className="flex items-start gap-1.5 text-xs text-amber-700 dark:text-amber-400">
                <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                {listedState === "listed"
                  ? `${template.name} says ${contact.company_name} isn't listed, but they are. Skip this step.`
                  : listedState === "checking"
                    ? `${template.name} says ${contact.company_name} isn't listed. Checking the site…`
                    : `${template.name} says ${contact.company_name} isn't listed, and the check failed. It can't be sent until the check works.`}
              </p>
            )}
          </>
        ) : (
          <>
            <div className="flex flex-wrap gap-1.5">
              {OUTREACH_STAGES.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setStageId(option.id)}
                  aria-pressed={option.id === stageId}
                  className={pillClass(option.id === stageId)}
                >
                  {option.name}
                </button>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              {stage?.description} Leads with: {angle.name.toLowerCase()} · asks for{" "}
              {contact.integration_request ?? angle.defaultAsk}.
            </p>
          </>
        )}
      </div>

      {/* Step 2: who it goes to */}
      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-medium text-muted-foreground">2. Send to</span>
        <input
          type="email"
          value={to}
          onChange={(event) => {
            setTo(event.target.value)
            setConfirming(false)
          }}
          placeholder="name@company.com"
          className={`${fieldClass} h-9 py-0`}
        />
      </label>

      {/* Step 3: review */}
      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-medium text-muted-foreground">
          {mode === "campaign"
            ? "3. Read the email and edit it if needed"
            : "3. Write the email with AI, then read and edit it"}
        </span>
        {mode === "ai" && (
          <div>
            <Button size="sm" variant={hasDraft ? "outline" : "default"} onClick={draft} disabled={busy !== null}>
              {busy === "draft" ? <Loader2 className="animate-spin" /> : <Sparkles />}
              {busy === "draft" ? "Writing…" : hasDraft ? "Rewrite draft" : "Write draft"}
            </Button>
          </div>
        )}
        {mode === "campaign" && !hasDraft && (
          <p className="text-xs text-muted-foreground">Pick an email above.</p>
        )}

        {hasDraft && (
          <>
            <input
              value={subject}
              onChange={(event) => {
                setSubject(event.target.value)
                setConfirming(false)
              }}
              placeholder="Subject"
              aria-label="Subject"
              className={`${fieldClass} h-9 py-0 font-medium`}
            />
            <textarea
              value={body}
              onChange={(event) => {
                setBody(event.target.value)
                setConfirming(false)
              }}
              rows={14}
              aria-label="Email body"
              className={`${fieldClass} leading-relaxed`}
            />
            {unfilled && (
              <p className="flex items-start gap-1.5 text-xs text-amber-700 dark:text-amber-400">
                <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                Replace {unfilled} before sending
                {unfilled === "[First Name]" ? " (no usable first name in the contact details)" : ""}.
              </p>
            )}
            <p className="text-xs text-muted-foreground">
              What&apos;s in these boxes is exactly what gets sent, under the TractorAuction.com logo
              and above an opt-out link. Check names, claims and the ask.
            </p>
          </>
        )}
      </div>

      {/* Step 4: send, with a confirmation step */}
      {hasDraft &&
        !optedOut &&
        !blockedByListing &&
        (confirming ? (
          <div className="flex flex-col gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-foreground">
              Send this email to <span className="font-semibold">{to.trim()}</span>? It can&apos;t be
              undone.
            </p>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => setConfirming(false)} disabled={busy !== null}>
                Cancel
              </Button>
              <Button size="sm" onClick={send} disabled={busy !== null}>
                {busy === "send" ? <Loader2 className="animate-spin" /> : <Send />}
                {busy === "send" ? "Sending…" : "Yes, send it"}
              </Button>
            </div>
          </div>
        ) : (
          <div>
            <Button size="sm" onClick={requestSend} disabled={busy !== null}>
              <Send />
              Send email…
            </Button>
          </div>
        ))}

      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  )
}
