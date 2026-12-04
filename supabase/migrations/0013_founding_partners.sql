-- Founding Auction Partners: the first 25 auction companies to join get the
-- founding offer (free leads forever, three months of free Featured Listings).
--
-- The flag lives on auction_sources: a founding partner is a company whose
-- listings we carry. Outreach copy may only quote spots remaining from a live
-- count, and the database enforces the cap so it can never be oversold.
alter table auction_sources
  add column if not exists is_founding_partner boolean not null default false;
alter table auction_sources
  add column if not exists founding_partner_since timestamptz;

create or replace function enforce_founding_partner_limit()
returns trigger
language plpgsql
as $$
begin
  if new.is_founding_partner and not coalesce(old.is_founding_partner, false) then
    -- Serialises concurrent grants so two admins can't both take spot 25.
    perform pg_advisory_xact_lock(hashtext('founding_partner_limit'));
    if (select count(*) from auction_sources where is_founding_partner and id <> new.id) >= 25 then
      raise exception 'All 25 founding partner spots are taken'
        using errcode = 'check_violation';
    end if;
    new.founding_partner_since := coalesce(new.founding_partner_since, now());
  elsif not new.is_founding_partner then
    new.founding_partner_since := null;
  end if;
  return new;
end;
$$;

drop trigger if exists founding_partner_limit on auction_sources;
create trigger founding_partner_limit
  before insert or update of is_founding_partner on auction_sources
  for each row execute function enforce_founding_partner_limit();
