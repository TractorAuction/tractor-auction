-- Founding partner perk: three months of free Featured Listings.
--
-- auction_sources.featured_until is the end of that window. It's set by the
-- same trigger that grants the founding spot (0013), so the two can't drift:
-- granting a spot starts three months, removing the spot ends them.
--
-- listings.featured_via_founding marks the listings this perk featured. When
-- the window ends only those are un-featured; a listing an admin featured by
-- hand (or sold as a placement) is never touched.
-- lib/listings/founding-featured.ts applies the window to listings.
alter table auction_sources add column if not exists featured_until timestamptz;
alter table listings add column if not exists featured_via_founding boolean not null default false;

create index if not exists listings_featured_via_founding_idx
  on listings(featured_via_founding) where featured_via_founding;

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
    new.featured_until := coalesce(new.featured_until, now() + interval '3 months');
  elsif not new.is_founding_partner then
    new.founding_partner_since := null;
    new.featured_until := null;
  end if;
  return new;
end;
$$;

-- Founding partners granted before this migration get their three months
-- from the day they joined.
update auction_sources
  set featured_until = founding_partner_since + interval '3 months'
  where is_founding_partner and featured_until is null and founding_partner_since is not null;
