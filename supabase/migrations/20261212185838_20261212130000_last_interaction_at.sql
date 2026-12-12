-- Interaction cooldown (votes, shares, saves) reads and writes this column.
-- It was referenced by the server code but never created, which made every vote fail.
alter table public.profiles
  add column if not exists last_interaction_at timestamptz;

revoke select (last_interaction_at) on table public.profiles from public, anon, authenticated;
revoke update (last_interaction_at) on table public.profiles from public, anon, authenticated;
