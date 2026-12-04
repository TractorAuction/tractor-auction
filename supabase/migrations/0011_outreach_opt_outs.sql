-- Outreach opt-outs.
--
-- Every outreach email carries an opt-out link (CAN-SPAM). An opt-out is kept
-- per email address, not per company row, because several CRM rows can share
-- one inbox (Ritchie Bros. and IronPlanet) and opting out covers all of them.
-- /api/outreach/send refuses any address listed here.
create table if not exists outreach_opt_outs (
  email text primary key check (email = lower(email)),
  opted_out_at timestamptz not null default now(),
  -- 'link' (clicked the footer link) or 'one_click' (mail client's unsubscribe button)
  method text
);

-- Staff only: the service role bypasses RLS, and no policy grants anyone else access.
alter table outreach_opt_outs enable row level security;

-- Shown on the CRM row so nobody is surprised when a send is refused.
alter table outreach_contacts add column if not exists opted_out_at timestamptz;
