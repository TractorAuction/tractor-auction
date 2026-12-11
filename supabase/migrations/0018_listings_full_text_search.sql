-- Site search on Postgres full-text search instead of Meilisearch.
--
-- The Meilisearch Cloud instance stopped existing (Dec 2026), and search had
-- been falling back to `ilike`, which only matched the whole phrase inside one
-- column ("deere 5075" found nothing). search_vector covers title, make, model
-- and description, weighted in that order, and is kept up to date by Postgres
-- itself (a generated column), so ingestion and admin edits need no changes.
--
-- lib/listings/queries.ts searches it with a prefix query: every word must
-- match, stemmed, and partial words count ("kub" finds Kubota).
alter table listings add column if not exists search_vector tsvector
  generated always as (
    setweight(to_tsvector('english', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(make, '') || ' ' || coalesce(model, '')), 'B') ||
    setweight(to_tsvector('english', coalesce(description, '')), 'C')
  ) stored;

create index if not exists listings_search_vector_idx on listings using gin (search_vector);
