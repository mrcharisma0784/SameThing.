-- Share card style saving (Thing + Quote).
--
-- `set_share_card_theme` and the CHECK constraints on share_palette / share_font lived outside the
-- migration history, and the earlier "patch in place" migration could silently skip them, which made
-- saving a style fail. This replaces them with one known, self-contained definition.
--
-- Rules (mirrors src/lib/share-card-themes.ts):
--   * only the owner can change a style
--   * Premium (and unlimited-credit accounts) pay nothing
--   * otherwise: 5 Same Credits to switch to a non-default palette, 2 to change the font
--   * nothing is charged when nothing changes

alter table public.things add column if not exists share_palette text;
alter table public.things add column if not exists share_font text;
alter table public.quotes add column if not exists share_palette text;
alter table public.quotes add column if not exists share_font text;

-- Replace any old allow-list constraints with one that matches the app's current keys.
do $$
declare con record;
begin
  for con in
    select c.conrelid::regclass as tbl, c.conname
    from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_namespace n on n.oid = t.relnamespace
    where c.contype = 'c' and n.nspname = 'public' and t.relname in ('things', 'quotes')
      and (pg_get_constraintdef(c.oid) ilike '%share_palette%'
           or pg_get_constraintdef(c.oid) ilike '%share_font%')
  loop
    execute format('alter table %s drop constraint %I', con.tbl, con.conname);
  end loop;
end
$$;

alter table public.things
  add constraint things_share_style_check check (
    (share_palette is null or share_palette in (
      'ember','moss','night','violet','ink','slate','ocean','rose','sunset','gold','paper','sage','sky','blush'))
    and (share_font is null or share_font in (
      'editorial','clean','mono','classic','book','modern','rounded','bold','script'))
  );
alter table public.quotes
  add constraint quotes_share_style_check check (
    (share_palette is null or share_palette in (
      'ember','moss','night','violet','ink','slate','ocean','rose','sunset','gold','paper','sage','sky','blush'))
    and (share_font is null or share_font in (
      'editorial','clean','mono','classic','book','modern','rounded','bold','script'))
  );

drop function if exists public.set_share_card_theme(uuid, text, uuid, text, text);

create function public.set_share_card_theme(
  _user_id uuid,
  _target_type text,
  _target_id uuid,
  _palette text,
  _font text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  palettes constant text[] := array[
    'ember','moss','night','violet','ink','slate','ocean','rose','sunset','gold','paper','sage','sky','blush'];
  fonts constant text[] := array[
    'editorial','clean','mono','classic','book','modern','rounded','bold','script'];
  p public.profiles%rowtype;
  owner_id uuid;
  cur_palette text;
  cur_font text;
  is_free boolean;
  cost integer := 0;
  new_credits integer;
begin
  if _target_type not in ('thing', 'quote')
     or _palette is null or _font is null
     or not (_palette = any (palettes)) or not (_font = any (fonts)) then
    return jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;

  select * into p from public.profiles where id = _user_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'profile_not_found');
  end if;

  if _target_type = 'thing' then
    select user_id, share_palette, share_font into owner_id, cur_palette, cur_font
    from public.things where id = _target_id and deleted_at is null for update;
  else
    select user_id, share_palette, share_font into owner_id, cur_palette, cur_font
    from public.quotes where id = _target_id and deleted_at is null for update;
  end if;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'target_not_found');
  end if;
  if owner_id is distinct from _user_id then
    return jsonb_build_object('ok', false, 'reason', 'not_owner');
  end if;

  cur_palette := coalesce(cur_palette, 'ember');
  cur_font := coalesce(cur_font, 'editorial');

  if cur_palette = _palette and cur_font = _font then
    return jsonb_build_object(
      'ok', true, 'changed', false, 'cost', 0, 'credits', coalesce(p.same_credits, 0),
      'palette', cur_palette, 'font', cur_font);
  end if;

  is_free := (p.plan = 'premium' and not coalesce(p.is_test_user, false)
              and (p.premium_until is null or p.premium_until > now()))
             or coalesce(p.same_credits_unlimited, false);

  if not is_free then
    if _palette <> 'ember' and _palette <> cur_palette then cost := cost + 5; end if;
    if _font <> cur_font then cost := cost + 2; end if;
    if coalesce(p.same_credits, 0) < cost then
      return jsonb_build_object(
        'ok', false, 'reason', 'insufficient_credits', 'cost', cost,
        'credits', coalesce(p.same_credits, 0));
    end if;
  end if;

  if _target_type = 'thing' then
    update public.things set share_palette = _palette, share_font = _font, updated_at = now()
    where id = _target_id;
  else
    update public.quotes set share_palette = _palette, share_font = _font, updated_at = now()
    where id = _target_id;
  end if;

  new_credits := coalesce(p.same_credits, 0);
  if cost > 0 then
    update public.profiles set same_credits = same_credits - cost
    where id = _user_id returning same_credits into new_credits;
    -- Keep the style change, balance debit and ledger entry atomic on any error.
    insert into public.same_credit_ledger (user_id, amount, reason)
    values (_user_id, -cost, 'share_style:' || _target_type);
  end if;

  return jsonb_build_object(
    'ok', true, 'changed', true, 'cost', cost, 'credits', new_credits,
    'palette', _palette, 'font', _font);
end;
$$;

revoke all on function public.set_share_card_theme(uuid, text, uuid, text, text) from public, anon, authenticated;
grant execute on function public.set_share_card_theme(uuid, text, uuid, text, text) to service_role;
