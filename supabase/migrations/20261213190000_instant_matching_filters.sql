-- Instant matching: optional gender and age range filters, applied in both directions.
alter table public.instant_match_queue
  add column if not exists want_gender text,
  add column if not exists min_age integer,
  add column if not exists max_age integer;

drop function if exists public.instant_match_ping(uuid, boolean);

create or replace function public.instant_match_ping(
  _user_id uuid, _fresh boolean, _gender text, _min_age integer, _max_age integer
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  me public.profiles%rowtype;
  adult boolean;
  found_id uuid;
  my_age integer;
begin
  perform pg_advisory_xact_lock(hashtext('instant_match'));

  select * into me from public.profiles where id = _user_id;
  if not found or me.birth_date is null or me.demographics_completed_at is null
     or me.banned_at is not null or me.deletion_scheduled_for is not null then
    return null;
  end if;
  my_age := extract(year from age(current_date, me.birth_date));
  adult := me.birth_date <= current_date - interval '18 years';

  delete from public.instant_match_queue where seen_at < now() - interval '1 hour';

  insert into public.instant_match_queue (user_id, want_gender, min_age, max_age)
  values (_user_id, _gender, _min_age, _max_age)
  on conflict (user_id) do update set
    seen_at = now(),
    want_gender = _gender,
    min_age = _min_age,
    max_age = _max_age,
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
    -- My filters against them, then their filters against me.
    and (_gender is null or p.gender = _gender)
    and (_min_age is null or extract(year from age(current_date, p.birth_date)) >= _min_age)
    and (_max_age is null or extract(year from age(current_date, p.birth_date)) <= _max_age)
    and (q.want_gender is null or q.want_gender = me.gender)
    and (q.min_age is null or my_age >= q.min_age)
    and (q.max_age is null or my_age <= q.max_age)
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

revoke all on function public.instant_match_ping(uuid, boolean, text, integer, integer) from public, anon, authenticated;
grant execute on function public.instant_match_ping(uuid, boolean, text, integer, integer) to service_role;
