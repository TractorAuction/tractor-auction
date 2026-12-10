# Outreach Agent: How to Use It

The outreach agent drafts partnership emails to auction companies with AI, lets
you review and edit each one, sends it from partnerships@tractorauction.com, and
tracks every company through the pipeline.

## 1. Getting in

1. Sign in at **tractorauction.com/login** with your admin account.
2. Open **tractorauction.com/admin/outreach** (or Admin → Outreach in the sidebar).

## 2. What you see

One row per company (43 prospects in 7 tiers, plus older contacts without a tier).

| Column | What it is |
|---|---|
| Tier | Priority. Tier 1 = largest platforms, Tier 7 = international (later phase). |
| Company | Name and website. |
| Contact & notes | Contact name, email, what integration to ask for, follow-up date and your notes. Edit and press **Save**. |
| Status | Where the company is in the pipeline (see below). |
| Email | The email composer. |

Filters at the top: by **status**, by **tier**, and **Follow-up due** (companies
whose follow-up date has arrived). **Export CSV** downloads the whole list.

## 3. Sending an email

1. In the company's **Email** column, click **Compose**.
2. Choose where the email comes from:
   - **Founding partner campaign**: Troy's approved emails, sent as written.
     Pick the step: Day 1 Revised 1, Day 4 FOMO 2, Day 8 FOMO 1, Day 14
     Revised 4, Day 21 FOMO 3. Revised 2, 3 and 5 are under "Other approved
     drafts". The first name and company name are filled in for you. If the
     contact has no usable first name, `[First Name]` stays in and the email
     can't be sent until you replace it.
     The composer checks whether the company already has live listings on
     the site and says so ("Listed: 12 live listings" or "Not listed").
     FOMO 1 and FOMO 2 say the company isn't listed, so they can't be sent
     to a listed company: use **Skip this step**. Adding the company's
     website under **Details** makes the check more reliable.
   - **AI draft**: pick the stage (First contact, Follow-up, Feed / API
     request, and so on) and click **Write draft**. Use this for the later
     stages, once a company has replied.
3. **Read it.** Edit the subject or body directly if anything is off. What is in the
   box is exactly what gets sent.
4. Click **Send**.

After a successful send, the outreach date is recorded and every email is
logged. The status moves to **Contacted** (first email) or **Followed up**
(later ones), but never backwards: a company that already replied keeps its
status.

### Running the founding partner campaign

**Fastest way: Batch email.** Click **Batch email** on the outreach page (the
**Founding partner campaign** tab opens first). It lists every company due a
campaign email: Day 1 for companies never emailed, and the next step for
companies whose next email is due. Each row shows its step. Tick who to send
to (Tier 4+ start unticked, since the offer is written for auction companies),
click **Prepare**, read the emails, then **Send** with one confirmation. Do
this once a day and the whole campaign runs on schedule. Companies that share
one inbox get one email naming all of them. A company that turns out to be
listed gets **Skip this step** instead of FOMO 1/2.

One at a time works too:

1. Send **Day 1** to a company. That starts the campaign for them.
2. Each send schedules the next email: 3, 4, 6 and 7 days later. The row says
   what's next ("Campaign next: Day 4 · FOMO 2").
3. Each morning, click **Campaign emails due** at the top. It lists every
   company whose next email is due. Open **Email**: the right step is already
   loaded. Read it, send it.
4. **Skip this step** marks the next email done without sending it (for
   example FOMO 1/2 when the company turns out to be listed); the one after it
   is due straight away. **Stop campaign** stops it for that company.
5. The campaign stops by itself when you move the company's status on
   (Replied, Declined and so on) or they opt out. To delay an email, change
   the follow-up date under **Details**.

### Subject line test

Open **Subject line test** on the outreach page and pick the test to run:
**Positioning** ("The Google of Tractor Auctions") or **Exclusivity** ("25
auction companies. FREE LEADS FOREVER."). Half the companies get that subject
on their Day 1 email and half keep the original. Each company always gets the
same half; the composer shows which. Don't edit the subject of a Day 1 email
during a test, or that email won't count.

Results show the reply rate for each half. A reply is any company whose
status shows they wrote back, including Declined, so keep statuses up to
date. Run one test at a time, and wait for at least 20 sends in each half
before deciding.

### Founding partner spots

The outreach page header shows how many of the 25 founding partner spots are
left. That live number is the only one to quote to a company. When a company
accepts, open **Admin → Sources**, find their source (add it first if needed)
and click **Make founding partner**. The site won't allow more than 25.

That also starts their **3 months of free Featured Listings**: every live
listing they have gets the Featured badge and the top-of-search spot,
including listings added later. The Sources page shows "Free Featured until
<date>". When the 3 months are up it switches off by itself. Listings you
featured by hand are never switched off by this.

Companies in the campaign don't show under **Follow-ups due**, so they can't
get an AI follow-up on top of a campaign email.

Every email goes out with the TractorAuction.com logo at the top and an
**opt-out link** at the bottom. When someone opts out, their row shows an
**Opted out** badge and any further email to that address is refused, for
every company that shares it.

The same happens automatically when an email **bounces** (the address doesn't
exist) or the recipient **marks it as spam**: the row shows **Email bounced**
or **Marked as spam** and the campaign stops. For a bounce, find the right
address and save it under **Details**, and the company can be emailed again.
Never re-add an address that was marked as spam.

Safety check: if the same email address was already contacted in the last 30 days
(for example Ritchie Bros. and IronPlanet share one contact), the send is blocked
with a message explaining why.

## 4. Tracking responses

Replies arrive in the inbox set as the reply-to address (see "Before the first
send" below). When a company replies, update its row:

| Status | Use it when |
|---|---|
| Pending | Not contacted yet |
| Contacted | First email sent (set automatically) |
| Follow up | Sent a follow-up |
| Responded | They replied |
| API requested | We asked for feed/API access |
| API received | They gave us access |
| Integration pending | Feed is being connected |
| Integrated | Their listings are live on the site |
| Declined | They said no |
| No response | Gave up after follow-ups |

Use **Notes** for anything said in the reply, and set a new **follow-up date** so
the company shows up under **Follow-up due** at the right time.

When a company sends feed or API details, forward them to the developer: a new
source is connected by configuration, without a site rebuild.

## 5. Before the first send

Campaign emails go out from **Troy Dunn &lt;partnerships@tractorauction.com&gt;**,
and replies come back to the same address. The domain has a mail (MX) record
as of 2026-12-05. Before the first real send:

1. From a personal email account, send a message to
   partnerships@tractorauction.com and confirm it arrives where someone reads it.
2. Make sure the email footer has the business postal address
   (`OUTREACH_POSTAL_ADDRESS`). US anti-spam law requires one.
3. Send one campaign email to yourself and check the logo, the wording and the
   opt-out link.

## 6. Good practice

- Start with Tier 1 (about 10 emails). Send a few, read the replies, then continue.
- Always read the draft. The AI follows strict rules (no invented facts, no
  pricing promises, under 200 words), but you know the relationship best.
- Follow up once after 7 days, then mark **No response** after a second follow-up.
