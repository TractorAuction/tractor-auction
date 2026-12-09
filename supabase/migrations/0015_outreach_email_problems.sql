-- Hard bounces and spam complaints on outreach email, reported by Resend's
-- webhook (/api/webhooks/resend).
--
-- Either one puts the address on outreach_opt_outs (method 'bounce' or
-- 'complaint'), so nothing more is sent to it, and flags the company so the
-- campaign stops and the row says why. Mailing a dead or complaining address
-- again is what gets a sending domain's reputation damaged.
alter table outreach_contacts add column if not exists email_problem text
  check (email_problem in ('bounced', 'complained'));
alter table outreach_contacts add column if not exists email_problem_at timestamptz;

-- Per email, for the record.
alter table outreach_emails add column if not exists problem text
  check (problem in ('bounced', 'complained'));
alter table outreach_emails add column if not exists problem_at timestamptz;

create index if not exists outreach_emails_resend_id_idx on outreach_emails(resend_id);
