-- Founding partner campaign sequence + a log of every outreach email.
--
-- Sequence state is kept small on purpose. Which step is next comes from the
-- last step sent; when it is due comes from follow_up_date (so an admin can
-- push it back by editing that date); whether the campaign still runs comes
-- from status and opted_out_at. Only the two stops that can't be derived,
-- "finished all five" and "stopped by hand", are stored.
alter table outreach_contacts add column if not exists campaign_last_step text;
alter table outreach_contacts add column if not exists campaign_stopped_at timestamptz;
alter table outreach_contacts add column if not exists campaign_stop_reason text
  check (campaign_stop_reason in ('completed', 'manual'));

-- One row per contact per email actually sent (an email to a shared inbox
-- logs a row for every company it covers).
create table if not exists outreach_emails (
  id uuid primary key default gen_random_uuid(),
  contact_id uuid not null references outreach_contacts(id) on delete cascade,
  to_email text not null,
  subject text not null,
  -- campaign-templates.ts id for campaign emails, null for AI drafts
  template_id text,
  -- templates.ts stage id for AI drafts, null for campaign emails
  ai_stage text,
  resend_id text,
  sent_at timestamptz not null default now()
);

create index if not exists outreach_emails_contact_id_idx on outreach_emails(contact_id, sent_at desc);

-- Staff only: the service role bypasses RLS, and no policy grants anyone else access.
alter table outreach_emails enable row level security;
