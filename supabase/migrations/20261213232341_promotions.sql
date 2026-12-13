create table if not exists public.promo_codes (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 80),
  code text not null unique check (code ~ '^[A-Z0-9_-]{3,24}$'),
  kind text not null check (kind in ('price','percent','trial_days','free_months','credits')),
  plan text not null default 'any' check (plan in ('any','monthly','yearly')),
  value numeric(10,2) not null check (value > 0),
  max_redemptions integer check (max_redemptions > 0),
  redeemed_count integer not null default 0,
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check (ends_at is null or ends_at > starts_at),
  check (kind <> 'percent' or value <= 100),
  check (kind not in ('trial_days','free_months','credits') or value = trunc(value)),
  check (kind <> 'price' or plan <> 'any')
);
create table if not exists public.promo_redemptions (
  id uuid primary key default gen_random_uuid(),
  promo_id uuid not null references public.promo_codes(id),
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (promo_id, user_id)
);
alter table public.promo_codes enable row level security;
alter table public.promo_redemptions enable row level security;
revoke all on public.promo_codes, public.promo_redemptions from anon, authenticated;
grant all on public.promo_codes, public.promo_redemptions to service_role;

-- Code row and profile row are locked, so the limit cannot be exceeded.
create or replace function public.redeem_promo(_user_id uuid, _code text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  c public.promo_codes%rowtype;
  p public.profiles%rowtype;
  premium boolean;
  until_at timestamptz;
begin
  select * into c from public.promo_codes where code = upper(trim(_code)) for update;
  if not found or not c.active then return jsonb_build_object('ok', false, 'reason', 'invalid'); end if;
  if c.starts_at > now() then return jsonb_build_object('ok', false, 'reason', 'not_started'); end if;
  if c.ends_at <= now() then return jsonb_build_object('ok', false, 'reason', 'expired'); end if;
  if exists (select 1 from public.promo_redemptions where promo_id = c.id and user_id = _user_id) then
    return jsonb_build_object('ok', false, 'reason', 'used');
  end if;
  if c.redeemed_count >= c.max_redemptions then return jsonb_build_object('ok', false, 'reason', 'full'); end if;

  select * into p from public.profiles where id = _user_id for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'invalid'); end if;
  premium := p.plan = 'premium' and (p.premium_until is null or p.premium_until > now());

  if c.kind = 'credits' then
    update public.profiles set same_credits = coalesce(same_credits, 0) + c.value::int where id = _user_id;
    insert into public.same_credit_ledger (user_id, amount, reason) values (_user_id, c.value::int, 'promo');
  elsif c.kind in ('trial_days','free_months') then
    if premium and (p.premium_until is null or c.kind = 'trial_days') then
      return jsonb_build_object('ok', false, 'reason', 'already_premium');
    end if;
    if c.kind = 'trial_days' and exists (
      select 1 from public.promo_redemptions r join public.promo_codes x on x.id = r.promo_id
      where r.user_id = _user_id and x.kind = 'trial_days') then
      return jsonb_build_object('ok', false, 'reason', 'trial_used');
    end if;
    until_at := (case when premium then p.premium_until else now() end)
      + case when c.kind = 'trial_days' then make_interval(days => c.value::int)
             else make_interval(months => c.value::int) end;
    update public.profiles set plan = 'premium', premium_until = until_at where id = _user_id;
  elsif premium then
    return jsonb_build_object('ok', false, 'reason', 'already_premium');
  end if;

  insert into public.promo_redemptions (promo_id, user_id) values (c.id, _user_id);
  update public.promo_codes set redeemed_count = redeemed_count + 1 where id = c.id;
  return jsonb_build_object('ok', true, 'kind', c.kind, 'value', c.value, 'plan', c.plan, 'until', until_at);
end; $$;
revoke all on function public.redeem_promo(uuid, text) from public, anon, authenticated;
grant execute on function public.redeem_promo(uuid, text) to service_role;
