-- Instant matching: pairs two people who are shaking their phones at the same time.
create table if not exists public.instant_match_queue (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  seen_at timestamptz not null default now(),
  partner_id uuid references public.profiles(id) on delete set null,
  matched_at timestamptz
);
alter table public.instant_match_queue enable row level security;
revoke all on public.instant_match_queue from anon, authenticated;
grant all on public.instant_match_queue to service_role;

create or replace function public.instant_match_ping(_user_id uuid, _fresh boolean)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  me public.profiles%rowtype;
  adult boolean;
  found_id uuid;
begin
  perform pg_advisory_xact_lock(hashtext('instant_match'));

  select * into me from public.profiles where id = _user_id;
  if not found or me.birth_date is null or me.demographics_completed_at is null
     or me.banned_at is not null or me.deletion_scheduled_for is not null then
    return null;
  end if;
  adult := me.birth_date <= current_date - interval '18 years';

  delete from public.instant_match_queue where seen_at < now() - interval '1 hour';

  insert into public.instant_match_queue (user_id) values (_user_id)
  on conflict (user_id) do update set
    seen_at = now(),
    partner_id = case when _fresh then null else instant_match_queue.partner_id end,
    matched_at = case when _fresh then null else instant_match_queue.matched_at end;

  select partner_id into found_id from public.instant_match_queue where user_id = _user_id;
  if found_id is not null then
    return found_id;
  end if;

  -- Under-18s are only ever matched with under-18s. Blocked pairs never match.
  select q.user_id into found_id
  from public.instant_match_queue q
  join public.profiles p on p.id = q.user_id
  where q.user_id <> _user_id
    and q.partner_id is null
    and q.seen_at > now() - interval '4 seconds'
    and p.birth_date is not null
    and (p.birth_date <= current_date - interval '18 years') = adult
    and p.demographics_completed_at is not null
    and p.banned_at is null
    and p.deletion_scheduled_for is null
    and not exists (
      select 1 from public.blocks b
      where (b.blocker_id = _user_id and b.blocked_id = q.user_id)
         or (b.blocker_id = q.user_id and b.blocked_id = _user_id)
    )
  order by q.seen_at desc
  limit 1;

  if found_id is not null then
    update public.instant_match_queue
    set partner_id = case when user_id = _user_id then found_id else _user_id end,
        matched_at = now()
    where user_id in (_user_id, found_id);
  end if;
  return found_id;
end;
$$;

revoke all on function public.instant_match_ping(uuid, boolean) from public, anon, authenticated;
grant execute on function public.instant_match_ping(uuid, boolean) to service_role;
