-- Clean-up found in QA on 2026-12-12, plus a guard so it can't recur.
--
-- 1. Two junk auction sources ("Fgxyd LLC", "Jnmcgal LLC") came from bot
--    partner applications sent in October, before the form was screened
--    (lib/security/form-guard.ts). Neither has listings. Their applications
--    are marked rejected and the sources removed. Approving a bot-looking
--    application is now refused in approvePartnerAsSource.
--
-- 2. Two companies were in outreach_contacts twice: a "No tier" row from an
--    earlier import next to the tiered row from seed_outreach.sql. The tiered
--    rows are the ones that were emailed; the extra rows were never emailed
--    and have no contact email. Only one held anything (a note), which is
--    kept on the remaining row. A unique index on the website's domain now
--    stops a second row for the same company.
--
-- Every step is keyed by id and guarded, so running this twice is harmless.

-- 1. Junk sources --------------------------------------------------------------
update partners
  set status = 'rejected',
      source_id = null,
      reviewed_at = now(),
      notes = concat_ws(E'\n\n', notes, 'Rejected 2026-12-12: bot application (random-letter text). Its auction source was removed.')
  where id in ('21f0dab0-b841-470f-b1eb-e4462ae0c0c3', '4d6d77c0-a3b1-40d9-833f-caac8fb88823')
    and status <> 'rejected';

delete from auction_sources s
  where s.id in ('9b0c2e2d-5c31-40a7-bc70-91d8b8d48816', 'b28964fa-3679-43a9-a655-3e9d7654146f')
    and not exists (select 1 from listings l where l.source_id = s.id);

-- Every other bot application still pending (224 of them, sent Oct 10 to Nov 16).
-- Leaves the one hand-typed "Test" application alone.
-- Same test as looksRandom() in lib/security/form-guard.ts: a word of 10+
-- letters with 4+ inner capitals and 4+ lowercase letters. Rejected, not
-- deleted, so any one can be set back to pending.
update partners p
  set status = 'rejected',
      reviewed_at = now(),
      notes = concat_ws(E'\n\n', p.notes, 'Rejected 2026-12-12: bot application (random-letter text).')
  where p.status = 'pending'
    and exists (
      select 1
      from unnest(array[p.company_name, p.contact_name, p.geographic_coverage, p.inventory_type, p.listings_per_month]) as field,
           regexp_split_to_table(coalesce(field, ''), '\s+') as word
      where word ~ '^[A-Za-z]{10,}$'
        and length(regexp_replace(substr(word, 2), '[^A-Z]', '', 'g')) >= 4
        and length(regexp_replace(word, '[^a-z]', '', 'g')) >= 4
    );

-- 2. Duplicate outreach contacts --------------------------------------------------
-- Keep the note from the extra Purple Wave row on the row that stays.
update outreach_contacts
  set notes = concat_ws(E'\n\n', notes, 'SOW priority 4. No-reserve model, high listing volume.')
  where id = '94469547-cdcc-4a17-8567-dfda20e26f68'
    and coalesce(notes, '') not like '%SOW priority 4%';

delete from outreach_contacts
  where id in ('46bfffbc-63a0-4e70-be0a-0c1bc49acd6b', 'ac3b895e-1150-461a-bd0e-3f216ab7186d')
    and outreach_date is null
    and contact_email is null;

-- One row per company website ("https://www.x.com/about" and "http://x.com"
-- are the same company). Fails if a duplicate is still there, which is the
-- point: fix the data first.
create unique index if not exists outreach_contacts_domain_key
  on outreach_contacts ((regexp_replace(lower(website_url), '^https?://(www[.])?|/.*$', '', 'g')))
  where website_url is not null;
