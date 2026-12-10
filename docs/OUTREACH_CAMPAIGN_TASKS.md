# Outreach Campaign: Task List

Source: "TractorAuction Outreach for Rony.docx" (campaign handoff from the client).
Each task below is checked against what the outreach agent does today
(`src/lib/outreach/*`, `src/app/api/outreach/*`, `src/app/admin/outreach/*`).

## What the client wants (summary)

- **Offer:** FREE LEADS FOREVER for the first 25 Founding Auction Partners, plus 3 months of free Featured Listings. The 12-month offer in Legacy 1 no longer applies.
- **Positioning line:** "Think of us as the Google of Tractor Auctions!"
- **Sender:** Troy Dunn, Founder, writing in the first person ("I").
- **Send order (5 touches):**

  | Day | Email | Condition |
  |---|---|---|
  | 1 | Revised 1: FREE LEADS FOREVER for [Company Name]? | none |
  | 4 | FOMO 2: Why isn't [Company Name] listed? | only if the company has no listings on the site |
  | 8 | FOMO 1: How many tractor buyers are you missing? | only if the company has no listings on the site |
  | 14 | Revised 4: Personal invitation | none |
  | 21 | FOMO 3: Will you be one of the 25? | none |

- **Rules:** stop the sequence after a reply or opt-out. Check names, listing status and remaining spots before each send. Only state spots remaining from a live count. Leave growth rankings, buyer volume and daily-loss claims out of the copy.
- **Subject tests:** "The Google of Tractor Auctions" vs "25 auction companies. FREE LEADS FOREVER." Change one subject at a time.
- **Logo:** https://www.tractorauction.com/logo-white.png
- Revised 2, 3 and 5 are also approved drafts but are not in the send order. Legacy 1 to 5 are kept for reference only.

---

## ⚠️ Blocking: conflicts to resolve with the client first

The current AI system prompt (`src/lib/outreach/generate-email.ts`) bans much of the new copy. These points need a decision before any build work:

- [x] **First person vs. "we".** Resolved: campaign emails are fixed templates in Troy's voice; the AI drafter keeps its own rules for later stages.
- [x] **Allowed claims.** Resolved for the campaign: the client's copy is sent as written.
- [x] **"AI-powered search engine" / "world's leading".** Client decision (2026-12-05): keep the wording.
- [ ] **"Could be discovering your competitors' auctions instead" (FOMO 1/2).** The client's own note says to avoid loss claims that aren't backed up. Ask whether this line can stay.
- [ ] **AI drafting vs. fixed templates.** Should the new emails go out word for word (with merge fields), or should Haiku still rewrite each one? **Recommendation:** use fixed templates for this campaign and keep the AI drafter for the older stages (API request, integration follow-up).
- [ ] **"Forever" and featured terms.** Get written terms for FREE LEADS FOREVER and the 3 free Featured months (start date, which listings qualify) so the platform can honour them.
- [x] **Sender mailbox.** Client decision (2026-12-05): send from and receive replies at `partnerships@tractorauction.com`, From name "Troy Dunn". The domain now has an MX record (`inbound-smtp.us-east-1.amazonaws.com`, checked 2026-12-05). Still to do: send a test email to that address and confirm it reaches a person.
- [x] **Postal address.** Received from the client 2026-12-09. Goes in `OUTREACH_POSTAL_ADDRESS` (Vercel env), not in the repo.
- [x] **Reply inbox.** The client confirmed on 2026-12-09 that partnerships@tractorauction.com receives mail (fixed at GoDaddy).

---

## 1. Email templates

- [x] Add the 5 sequence emails (Revised 1, FOMO 2, FOMO 1, Revised 4, FOMO 3) as fixed templates with merge fields `[First Name]` and `[Company Name]`.
- [x] Add Revised 2, 3 and 5 as optional manual templates.
- [ ] Store the Legacy 1 to 5 drafts read-only in docs, or leave them out of the app.
- [x] Merge fields: work out the first name from `contact_name`. Pick a fallback greeting when it's missing (ask the client: "Hi there" or block the send).
- [x] Block sending while any `[...]` placeholder is still in the subject or body.
- [x] Sign-off block: "Troy Dunn, Founder | TractorAuction.com".
- [x] Send multipart HTML + text (today it's `text` only) so the logo appears in the header. Keep the HTML light so the email doesn't land in spam.
- [x] Add an opt-out line and link to every email (needed for CAN-SPAM). Postal address goes in via `OUTREACH_POSTAL_ADDRESS`. **Still need the address from the client.**

## 2. Sequence engine

- [x] Schema for each contact's place in the sequence (migration 0012): `campaign_last_step`, `campaign_stopped_at`, `campaign_stop_reason`. The due date is the existing `follow_up_date`; the next step and whether the campaign still runs are derived (`campaignState()` in `campaign-templates.ts`).
- [x] `outreach_emails` log table: contact_id, to_email, subject, template_id or ai_stage, resend_id, sent_at. `subject_variant` is left for §6.
- [x] Schedule steps for Days 1, 4, 8, 14 and 21: each send sets the next due date by the campaign's gaps (3, 4, 6, 7 days), computed on the server.
- [x] Skip rule (manual for now): "Skip this step" in the composer. Automatic skipping waits on the listing check in §4.
- [x] Manual flow: a "Campaign emails due" card filters the queue, and each email is still reviewed before sending. No auto-send cron.
- [x] Campaign batch send: the batch page's "Founding partner campaign" tab (the default) lists every company due Day 1 or its next step, prepares the template emails instantly (with the subject test applied), checks listing status for FOMO steps and offers Skip, and sends with one confirmation.
- [x] Shared inboxes: in the campaign batch, companies at one address and due the same step get one email naming all of them, and all advance together.
- [x] AI batch overlap: not a real conflict. Whichever first email is sent moves the company out of "pending", so it drops out of the other list; campaign companies were already excluded from AI follow-ups. Opted-out, bounced and complained addresses are now excluded from every batch tab.

## 3. Stop conditions

- [x] Stop the sequence when the status moves to replied, declined or any later stage. This is derived from the status, so updating the row is enough. "Stop campaign" in the composer stops it by hand.
- [x] Opt-out endpoint, `/api/outreach/unsubscribe`, with a signed token, copying the pattern in `api/alerts/unsubscribe`. It sets a new `opted_out` status or flag and stops the sequence.
- [ ] Optional: detect replies automatically with a Resend inbound webhook. This needs the MX/inbox decision.
- [x] Stop on hard bounces and spam complaints: `/api/webhooks/resend` (signature-verified) adds the address to the blocklist, flags every company at it (`email_problem`, migration 0015) and stops their campaign. Temporary bounces are ignored. A new contact email clears the flag. **Setup:** create the webhook in Resend and set `RESEND_WEBHOOK_SECRET`.

## 4. Pre-send checks

- [x] **Listing status check** (`lib/outreach/listing-presence.ts`): counts active listings matched by source (linked, or same domain/name), by `original_url` on the company's domain, or by `auction_company` name. The composer shows "Listed / Not listed" and blocks FOMO 1/2 for listed companies; the send route re-checks and refuses if listed or if the check fails.
- [ ] **Name check:** show the parsed first name and company name in the preview for confirmation.
- [x] **Founding spots check:** the live remaining count ("N of 25 founding partner spots left") is shown in the outreach header.

## 5. Founding partner tracking (product side)

- [x] `is_founding_partner` and `founding_partner_since` on `auction_sources` (migration 0013), with a "Make / Remove founding partner" button on Admin → Sources.
- [x] Spots remaining = 25 − the number of founding partners, shown on Sources and Outreach. A merge field for the count is still open: only add it if the client wants live counts in the copy.
- [x] Cap of 25 enforced by a database trigger, which serialises concurrent grants; the UI disables the button when the spots are full.
- [x] **3 months of free Featured** (migration 0016, `lib/listings/founding-featured.ts`): granting a founding spot sets `auction_sources.featured_until` to 3 months out (in the same trigger as the cap). All of that source's active listings are featured, including new ones from each feed sync, and un-featured when the window ends or the spot is removed. Only listings this perk featured are un-featured (`featured_via_founding`). Applied on grant/remove, after every feed sync, and daily from the ingest cron. **Defaults, pending client confirmation:** starts on the day they join, covers all listings, shown where Featured already shows (top of search, homepage featured, badge).
- [ ] Update the partner landing page (`src/app/partner/page.tsx`) to the founding-partner offer and the "Google of Tractor Auctions" line, if the client approves.

## 6. Subject line A/B test

- [x] Store the subject test and arm on each sent email (`outreach_emails.subject_test` / `subject_variant`, migration 0014). The server decides the arm; an edited subject is recorded as `custom` and not counted.
- [x] Assign arms per company with a stable 50/50 hash on the Day 1 email. One test runs at a time, chosen on the outreach page (`app_settings`).
- [x] Report reply rate per arm on the outreach page, with "too early to call" under 20 sends per arm.
- [ ] Ask whether the client wants Resend open tracking turned on. Opens would give a faster signal than replies, but are unreliable with Apple Mail privacy.

## 7. Admin UI

- [ ] Composer: pick a template (sequence step) or the AI stage. Show the merged preview, editable as today.
- [ ] Outreach table: new columns for sequence step, next send date, listed or not, and opted out.
- [ ] "Due today" filter or queue for sequence sends.
- [ ] Batch page (`/admin/outreach/batch`): support template-based batches.

## 8. Docs and handover

- [ ] Rewrite `docs/OUTREACH_GUIDE.md` for the founding-partner sequence: send order, stop rules, subject testing, opt-outs.
- [ ] Update `OUTREACH_SOURCES.md` and the system prompt header comment so they don't contradict the new copy rules.
- [ ] Before the first live send, send a test of every template to Troy and Rony and check rendering in Gmail and Outlook.

---

## Suggested order

1. Resolve the blocking questions with the client.
2. Templates, opt-out and the HTML email with the logo (§1, §3 opt-out).
3. Email log, sequence schema and the "Due today" queue (§2, §7).
4. Listing-status check and founding-partner tracking (§4, §5).
5. A/B subject reporting and the docs update (§6, §8).
