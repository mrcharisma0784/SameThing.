-- Full date of birth collected at registration. Age is derived from it.
-- Private: never selectable by clients, only via the server (service role).
alter table public.profiles
  add column if not exists birth_date date
    check (birth_date is null or (birth_date >= date '1900-01-01' and birth_date <= current_date));

revoke select (birth_date) on table public.profiles from public, anon, authenticated;
revoke update (birth_date) on table public.profiles from public, anon, authenticated;
