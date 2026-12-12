-- Custom tags. SimpleThing: max 5, first one free, then 2 Same Credits each.
-- Premium: max 15, free. Charge and save happen in one locked transaction.
create or replace function public.add_custom_tag(_user_id uuid, _tag text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  p public.profiles%rowtype;
  current_tags text[];
  is_premium boolean;
  max_tags integer;
  cost integer := 0;
begin
  select * into p from public.profiles where id = _user_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'profile_not_found');
  end if;

  current_tags := coalesce(p.custom_tags, '{}');
  if _tag = any (current_tags) then
    return jsonb_build_object('ok', true, 'cost', 0, 'tags', to_jsonb(current_tags));
  end if;

  is_premium := p.plan = 'premium' and (p.premium_until is null or p.premium_until > now());
  max_tags := case when is_premium then 15 else 5 end;
  if cardinality(current_tags) >= max_tags then
    return jsonb_build_object('ok', false, 'reason', 'limit', 'limit', max_tags,
      'tags', to_jsonb(current_tags));
  end if;

  if not is_premium and cardinality(current_tags) >= 1
     and not coalesce(p.same_credits_unlimited, false) then
    cost := 2;
    if coalesce(p.same_credits, 0) < cost then
      return jsonb_build_object('ok', false, 'reason', 'insufficient_credits',
        'tags', to_jsonb(current_tags));
    end if;
  end if;

  current_tags := current_tags || _tag;
  update public.profiles
  set custom_tags = current_tags, same_credits = coalesce(same_credits, 0) - cost
  where id = _user_id;

  if cost > 0 then
    insert into public.same_credit_ledger (user_id, amount, reason)
    values (_user_id, -cost, 'custom_tag');
  end if;

  return jsonb_build_object('ok', true, 'cost', cost, 'tags', to_jsonb(current_tags));
end;
$$;

revoke all on function public.add_custom_tag(uuid, text) from public, anon, authenticated;
grant execute on function public.add_custom_tag(uuid, text) to service_role;
