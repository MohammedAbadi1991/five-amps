-- homes.active_source_id points at sources. Deleting a source makes Postgres look for
-- homes that still point at it; this index answers that without reading every home.
-- (Found by "aws amplifygen3 db lint": unindexed_foreign_keys.)
create index homes_active_source_idx on public.homes (active_source_id);
