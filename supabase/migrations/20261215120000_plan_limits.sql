-- Daily limits per plan for Things, Boosts and Instant matches. Keep in step with src/lib/plan-limits.ts.
create table if not exists public.quota_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('thing', 'boost', 'match')),
  created_at timestamptz not null default now()
);
create index if not exists quota_events_user_idx on public.quota_events (user_id, kind, created_at desc);
alter table public.quota_events enable row level security;
revoke all on public.quota_events from anon, authenticated;
grant all on public.quota_events to service_role;

-- Count what was already posted today.
insert into public.quota_events (user_id, kind, created_at)
select user_id, 'thing', created_at from public.things
where created_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc'
  and user_id is not null;

create or replace function public.utc_today() returns timestamptz language sql stable as
$$ select date_trunc('day', now() at time zone 'utc') at time zone 'utc' $$;

create or replace function public.is_premium_now(_user_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select plan = 'premium' and is_test_user is not true
    and (premium_until is null or premium_until > now())
    from public.profiles where id = _user_id), false)
$$;

-- null means unlimited.
create or replace function public.plan_limit(_user_id uuid, _kind text) returns integer
language sql stable security definer set search_path = public as $$
  select case _kind
    when 'thing' then case when public.is_premium_now(_user_id) then 10 else 5 end
    when 'boost' then case when public.is_premium_now(_user_id) then 5 else 2 end
    when 'match' then case when public.is_premium_now(_user_id) then null else 5 end
  end
$$;

create or replace function public.has_match_quota(_user_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.plan_limit(_user_id, 'match') is null or (
    select count(*) from public.quota_events
    where user_id = _user_id and kind = 'match' and created_at >= public.utc_today()
  ) < public.plan_limit(_user_id, 'match')
$$;

create or replace function public.record_thing_quota() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform pg_advisory_xact_lock(hashtext('quota:' || new.user_id::text));
  if (select count(*) from public.quota_events
      where user_id = new.user_id and kind = 'thing' and created_at >= public.utc_today())
     >= public.plan_limit(new.user_id, 'thing') then
    raise exception 'thing_daily_limit';
  end if;
  insert into public.quota_events (user_id, kind) values (new.user_id, 'thing');
  return new;
end;
$$;
drop trigger if exists things_quota on public.things;
create trigger things_quota before insert on public.things
  for each row execute function public.record_thing_quota();

-- Raising here also rolls back the credit charge made in the same transaction.
create or replace function public.record_boost_quota() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  used integer;
  last_at timestamptz;
  wait_for interval;
begin
  perform pg_advisory_xact_lock(hashtext('quota:' || new.user_id::text));
  select count(*) filter (where created_at >= public.utc_today()), max(created_at)
    into used, last_at
    from public.quota_events where user_id = new.user_id and kind = 'boost';
  wait_for := case when public.is_premium_now(new.user_id)
    then interval '15 minutes' else interval '60 minutes' end;
  if used >= public.plan_limit(new.user_id, 'boost') then
    raise exception 'boost_daily_limit';
  end if;
  if last_at > now() - wait_for then
    raise exception 'boost_cooldown';
  end if;
  insert into public.quota_events (user_id, kind) values (new.user_id, 'boost');
  return new;
end;
$$;
drop trigger if exists things_boost_quota on public.things;
create trigger things_boost_quota before update of boosted_at on public.things
  for each row when (new.boosted_at is not null and new.boosted_at is distinct from old.boosted_at)
  execute function public.record_boost_quota();

-- One use for each side, only when a match is actually made.
create or replace function public.record_match_quota() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.quota_events (user_id, kind) values (new.user_id, 'match');
  return new;
end;
$$;
drop trigger if exists instant_match_quota on public.instant_match_queue;
create trigger instant_match_quota after update of partner_id on public.instant_match_queue
  for each row when (old.partner_id is null and new.partner_id is not null)
  execute function public.record_match_quota();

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

  if not public.has_match_quota(_user_id) then
    return null;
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
    and public.has_match_quota(p.id)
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

create or replace function public.publish_due_things()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  s public.scheduled_things%rowtype;
  p public.profiles%rowtype;
  new_id uuid;
  reason text;
  published integer := 0;
begin
  for s in
    select * from public.scheduled_things
    where failed_reason is null and publish_at <= now()
    order by publish_at
    limit 100
    for update skip locked
  loop
    begin
      select * into p from public.profiles where id = s.user_id;
      reason := case
        when p.banned_at is not null or p.suspended_until > now() then 'Account suspended.'
        when p.muted_until > now() then 'Account was muted.'
        when p.paused_at is not null or p.deletion_scheduled_for is not null then 'Account was paused or closing.'
        when (select count(*) from public.quota_events q
              where q.user_id = s.user_id and q.kind = 'thing' and q.created_at >= public.utc_today())
             >= public.plan_limit(s.user_id, 'thing')
          then 'Daily Thing limit was already reached.'
      end;
      if reason is not null then
        update public.scheduled_things set failed_reason = reason where id = s.id;
        continue;
      end if;

      insert into public.things (user_id, raw_text, simplified_text, title, language, tags,
        is_anonymous, is_open_to_chat, comments_closed, visibility, safety_flag, hidden, thing_type, comment_audience)
      values (s.user_id, s.raw_text, btrim(s.raw_text), s.title, coalesce(p.language, 'en'), s.tags,
        s.is_anonymous, coalesce(p.messages_open, false), s.comments_closed, s.visibility, false, false, s.thing_type, s.comment_audience)
      returning id into new_id;

      update public.profiles set last_post_at = now() where id = s.user_id;
      delete from public.scheduled_things where id = s.id;
      published := published + 1;

      -- A mention problem must never block the post itself.
      begin
        insert into public.mentions (thing_id, comment_id, mentioned_user_id, author_user_id)
        select new_id, null, m.id, s.user_id
        from public.profiles m
        where m.id <> s.user_id and m.allow_mentions is distinct from false
          and lower(m.username) in (
            select lower(x[1]) from regexp_matches(s.raw_text, '@([A-Za-z0-9_.]+)', 'g') x)
        on conflict do nothing;
      exception when others then
        raise warning 'scheduled mention failed: %', sqlerrm;
      end;
    exception when others then
      update public.scheduled_things set failed_reason = 'Could not publish.' where id = s.id;
      raise warning 'scheduled publish failed: %', sqlerrm;
    end;
  end loop;
  return published;
end;
$$;
