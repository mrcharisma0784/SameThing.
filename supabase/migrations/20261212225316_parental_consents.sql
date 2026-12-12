-- Parent / guardian approval for people under 15. Service-role only.
create table if not exists public.parental_consents (
  user_id uuid primary key references auth.users(id) on delete cascade,
  parent_email text not null,
  gender text not null,
  token_hash text not null unique,
  status text not null default 'pending' check (status in ('pending','approved','denied')),
  sent_at timestamptz not null default now(),
  expires_at timestamptz not null,
  decided_at timestamptz
);
alter table public.parental_consents enable row level security;
revoke all on public.parental_consents from public, anon, authenticated;
grant all on public.parental_consents to service_role;
