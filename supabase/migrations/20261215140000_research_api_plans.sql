-- Research API plans (Hobby, Standard, Researcher, Enterprise), daily limits, variable credit cost
-- and community statistics. The base tables are created only when they do not exist yet.
alter table public.profiles add column if not exists api_credits integer not null default 0;

create table if not exists public.api_access_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade,
  applicant_name text not null, email text not null, organization text,
  use_case text not null, requested_scopes text[] not null, expected_volume text not null,
  status text not null default 'pending', admin_note text, reviewed_at timestamptz,
  application_notice_seen_at timestamptz, retry_after timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.api_keys (
  id uuid primary key default gen_random_uuid(),
  request_id uuid references public.api_access_requests(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade,
  name text not null, applicant_name text, email text, organization text,
  key_prefix text not null, secret_hash text not null unique, secret_ciphertext text,
  scopes text[] not null, rate_plan text not null, expires_at timestamptz, revoked_at timestamptz,
  last_used_at timestamptz, created_by uuid, created_at timestamptz not null default now()
);
create table if not exists public.api_request_logs (
  id bigint generated always as identity primary key,
  api_key_id uuid references public.api_keys(id) on delete cascade,
  request_id text, method text, endpoint text, status_code integer,
  rows_returned integer, latency_ms integer, created_at timestamptz not null default now()
);
create table if not exists public.api_credit_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  amount integer not null, reason text not null, request_id text,
  created_at timestamptz not null default now()
);
create table if not exists public.api_credit_purchase_intents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  pack_key text not null, credits integer not null, amount_cents integer not null,
  currency text not null default 'USD', status text not null default 'pending', provider text,
  created_at timestamptz not null default now()
);

-- Enterprise values agreed per company. Null falls back to Standard.
alter table public.api_keys
  add column if not exists custom_rpm integer,
  add column if not exists custom_rpd integer,
  add column if not exists custom_monthly_credits integer;

-- Drop old plan-name checks, then rename the old plans.
do $$
declare c record;
begin
  for c in
    select con.conrelid::regclass as tbl, con.conname
    from pg_constraint con
    join pg_attribute a on a.attrelid = con.conrelid and a.attnum = any(con.conkey)
    where con.contype = 'c'
      and ((con.conrelid = 'public.api_keys'::regclass and a.attname = 'rate_plan')
        or (con.conrelid = 'public.api_access_requests'::regclass and a.attname = 'expected_volume'))
  loop
    execute format('alter table %s drop constraint %I', c.tbl, c.conname);
  end loop;
end $$;
update public.api_keys set rate_plan = case rate_plan when 'pilot' then 'hobby' else 'researcher' end
  where rate_plan in ('pilot', 'bulk');
update public.api_access_requests
  set expected_volume = case expected_volume when 'pilot' then 'hobby' else 'researcher' end
  where expected_volume in ('pilot', 'bulk');
alter table public.api_keys add constraint api_keys_rate_plan_check
  check (rate_plan in ('hobby', 'standard', 'researcher', 'enterprise'));
alter table public.api_access_requests add constraint api_access_requests_volume_check
  check (expected_volume in ('hobby', 'standard', 'researcher', 'enterprise'));

create table if not exists public.api_usage_counters (
  user_id uuid not null references public.profiles(id) on delete cascade,
  bucket text not null check (bucket in ('minute', 'day')),
  starts_at timestamptz not null,
  requests integer not null default 0,
  primary key (user_id, bucket, starts_at)
);

do $$
declare t text;
begin
  foreach t in array array['api_access_requests', 'api_keys', 'api_request_logs',
    'api_credit_ledger', 'api_credit_purchase_intents', 'api_usage_counters']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

-- Keep in step with API_RATE_PLANS in src/lib/api/api-catalog.ts.
create or replace function public.api_plan_limits(_key public.api_keys,
  out rpm integer, out rpd integer, out monthly integer)
language sql stable as $$
  select
    case (_key).rate_plan when 'hobby' then 20 when 'researcher' then 30
      when 'enterprise' then coalesce((_key).custom_rpm, 60) else 60 end,
    case (_key).rate_plan when 'hobby' then 500 when 'researcher' then 1000
      when 'enterprise' then coalesce((_key).custom_rpd, 2000) else 2000 end,
    case (_key).rate_plan when 'hobby' then 2000 when 'researcher' then 30000
      when 'enterprise' then coalesce((_key).custom_monthly_credits, 10000) else 10000 end
$$;

-- Adds the plan allowance once per UTC month.
create or replace function public.api_grant_monthly_credits(_user_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  k public.api_keys%rowtype;
  amount integer;
  tag text := 'monthly:' || to_char(now() at time zone 'utc', 'YYYY-MM');
begin
  perform pg_advisory_xact_lock(hashtext('api:' || _user_id::text));
  select * into k from public.api_keys
    where user_id = _user_id and revoked_at is null order by created_at desc limit 1;
  if not found or exists (select 1 from public.api_credit_ledger
    where user_id = _user_id and reason = tag) then
    return;
  end if;
  amount := (public.api_plan_limits(k)).monthly;
  update public.profiles set api_credits = coalesce(api_credits, 0) + amount where id = _user_id;
  insert into public.api_credit_ledger (user_id, amount, reason) values (_user_id, amount, tag);
end;
$$;

create or replace function public.api_authorize_usage(_api_key_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  k public.api_keys%rowtype;
  l record;
  minute_start timestamptz := date_trunc('minute', now());
  day_start timestamptz := date_trunc('day', now() at time zone 'utc') at time zone 'utc';
  used integer;
begin
  select * into k from public.api_keys where id = _api_key_id and revoked_at is null;
  if not found then return jsonb_build_object('ok', false, 'reason', 'inactive'); end if;
  perform public.api_grant_monthly_credits(k.user_id);
  select * into l from public.api_plan_limits(k);
  delete from public.api_usage_counters where user_id = k.user_id and starts_at < day_start;
  select coalesce(sum(requests), 0) into used from public.api_usage_counters
    where user_id = k.user_id and bucket = 'day' and starts_at = day_start;
  if used >= l.rpd then
    return jsonb_build_object('ok', false, 'reason', 'daily_limit',
      'retry_after', ceil(extract(epoch from day_start + interval '1 day' - now())));
  end if;
  select coalesce(sum(requests), 0) into used from public.api_usage_counters
    where user_id = k.user_id and bucket = 'minute' and starts_at = minute_start;
  if used >= l.rpm then
    return jsonb_build_object('ok', false, 'reason', 'minute_limit', 'retry_after', 60);
  end if;
  if (select coalesce(api_credits, 0) from public.profiles where id = k.user_id) < 1 then
    return jsonb_build_object('ok', false, 'reason', 'insufficient_api_credits');
  end if;
  insert into public.api_usage_counters (user_id, bucket, starts_at, requests)
  values (k.user_id, 'day', day_start, 1), (k.user_id, 'minute', minute_start, 1)
  on conflict (user_id, bucket, starts_at)
    do update set requests = api_usage_counters.requests + 1;
  return jsonb_build_object('ok', true, 'reason', 'ok');
end;
$$;

create or replace function public.api_charge_credits(_user_id uuid, _amount integer, _request_id text)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  update public.profiles set api_credits = api_credits - _amount
    where id = _user_id and _amount > 0 and api_credits >= _amount;
  if not found then return false; end if;
  insert into public.api_credit_ledger (user_id, amount, reason)
    values (_user_id, -_amount, 'request:' || _request_id);
  return true;
end;
$$;

-- Totals only. If any non-empty group in a breakdown has fewer than 10 people, the whole
-- breakdown is withheld so it cannot be worked out from the total.
create or replace function public.api_community_stats() returns jsonb
language sql stable security definer set search_path = public as $$
  with people as (
    select nullif(gender, '') as gender,
      case when birth_date is not null then extract(year from age(current_date, birth_date))::int end
        as age
    from public.profiles
    where banned_at is null and deletion_scheduled_for is null
  ),
  genders as (
    select coalesce(gender, 'unspecified') as name, count(*) as n from people group by 1
  ),
  ages as (
    select case when age is null then 'unspecified' when age < 18 then 'under_18'
      when age < 25 then '18_24' when age < 35 then '25_34' when age < 45 then '35_44'
      else '45_plus' end as name, count(*) as n
    from people group by 1
  )
  select jsonb_build_object(
    'registered_accounts', (select count(*) from people),
    'gender', (select case when min(n) >= 10 then jsonb_object_agg(name,
      jsonb_build_object('count', n, 'percent', round(100.0 * n / (select count(*) from people), 1)))
      end from genders),
    'age_groups', (select case when min(n) >= 10 then jsonb_object_agg(name,
      jsonb_build_object('count', n, 'percent', round(100.0 * n / (select count(*) from people), 1)))
      end from ages),
    'average_age', (select case when count(age) >= 10 then round(avg(age), 1) end from people),
    'minimum_group_size', 10
  )
$$;

do $$
declare f text;
begin
  foreach f in array array['api_grant_monthly_credits(uuid)', 'api_authorize_usage(uuid)',
    'api_charge_credits(uuid, integer, text)', 'api_community_stats()']
  loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;
