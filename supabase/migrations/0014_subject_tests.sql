-- Subject line tests for the founding partner campaign.
--
-- The client's brief: try "The Google of Tractor Auctions" (positioning) and
-- "25 auction companies. FREE LEADS FOREVER." (exclusivity) against the Day 1
-- subject, one change at a time. Each send records which test and which arm
-- it was in; replies are read off the contact's status.
alter table outreach_emails add column if not exists subject_test text;
-- 'control' (the template's own subject), 'variant' (the challenger), or
-- 'custom' (the admin edited the subject, so it counts for neither arm)
alter table outreach_emails add column if not exists subject_variant text
  check (subject_variant in ('control', 'variant', 'custom'));

-- Small key/value store for admin-switchable settings, starting with which
-- subject test is running. Staff only: RLS on, no policies.
create table if not exists app_settings (
  key text primary key,
  value jsonb,
  updated_at timestamptz not null default now()
);
alter table app_settings enable row level security;
