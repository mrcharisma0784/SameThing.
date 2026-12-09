-- Share card styles: more colours and fonts.
--
-- The app now offers these palette keys:
--   ember, moss, night, violet, ink, slate, ocean, rose, sunset, gold, paper, sage, sky, blush
-- and these font keys:
--   editorial, clean, mono, classic, book, modern, rounded, bold, script
--
-- `public.set_share_card_theme(...)` and any CHECK constraints on `share_palette` / `share_font`
-- (things, quotes) were created outside this repository's migration history, so their exact text
-- is not known here. Instead of replacing them blindly, this migration reads their current
-- definitions, extends the allowed lists in place, and leaves everything else (credit costs,
-- ownership checks) untouched. If a definition does not look like a plain allow-list, it is left
-- alone and a NOTICE is raised so it can be updated by hand.

do $$
declare
  new_palettes constant text[] := array[
    'ink','slate','ocean','rose','sunset','gold','paper','sage','sky','blush'
  ];
  new_fonts constant text[] := array[
    'classic','book','modern','rounded','bold','script'
  ];
  fn record;
  def text;
  patched text;
  con record;
  extra text;
begin
  -- 1) CHECK constraints on the stored style columns.
  for con in
    select c.conrelid::regclass as tbl, c.conname, pg_get_constraintdef(c.oid) as condef
    from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_namespace n on n.oid = t.relnamespace
    where c.contype = 'c'
      and n.nspname = 'public'
      and t.relname in ('things', 'quotes')
      and (pg_get_constraintdef(c.oid) ilike '%share_palette%'
           or pg_get_constraintdef(c.oid) ilike '%share_font%')
  loop
    patched := con.condef;
    if con.condef ilike '%share_palette%' and con.condef like '%''violet''%'
       and con.condef not like '%''blush''%' then
      select string_agg(format('%L', p), ', ') into extra from unnest(new_palettes) p;
      patched := replace(patched, '''violet''', '''violet'', ' || extra);
    end if;
    if con.condef ilike '%share_font%' and con.condef like '%''mono''%'
       and con.condef not like '%''script''%' then
      select string_agg(format('%L', f), ', ') into extra from unnest(new_fonts) f;
      patched := replace(patched, '''mono''', '''mono'', ' || extra);
    end if;
    if patched is distinct from con.condef then
      begin
        execute format('alter table %s drop constraint %I', con.tbl, con.conname);
        execute format('alter table %s add constraint %I %s', con.tbl, con.conname, patched);
      exception when others then
        raise notice 'could not extend constraint % on % (%); extend it manually', con.conname, con.tbl, sqlerrm;
      end;
    elsif con.condef not like '%''blush''%' and con.condef not like '%''script''%' then
      raise notice 'share style constraint % on % was not changed; extend it manually', con.conname, con.tbl;
    end if;
  end loop;

  -- 2) The RPC that validates and saves a style.
  for fn in
    select p.oid, p.proname
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'set_share_card_theme'
  loop
    def := pg_get_functiondef(fn.oid);
    patched := def;
    if def like '%''violet''%' and def not like '%''blush''%' then
      select string_agg(format('%L', p), ', ') into extra from unnest(new_palettes) p;
      patched := replace(patched, '''violet''', '''violet'', ' || extra);
    end if;
    if patched like '%''mono''%' and patched not like '%''script''%' then
      select string_agg(format('%L', f), ', ') into extra from unnest(new_fonts) f;
      patched := replace(patched, '''mono''', '''mono'', ' || extra);
    end if;
    if patched is distinct from def then
      begin
        execute patched;
      exception when others then
        raise notice 'could not extend set_share_card_theme (%); add the new palette/font keys manually', sqlerrm;
      end;
    elsif def not like '%''blush''%' or def not like '%''script''%' then
      raise notice 'set_share_card_theme was not changed; add the new palette/font keys to its allow-lists manually';
    end if;
  end loop;
end
$$;
