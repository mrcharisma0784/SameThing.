-- Research API Terms of Use acceptance, recorded with each access request.
alter table public.api_access_requests
  add column if not exists terms_version text,
  add column if not exists terms_accepted_at timestamptz;
