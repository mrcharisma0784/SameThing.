-- Who may comment on a Thing, chosen separately from who can see it.
alter table public.things
  add column if not exists comment_audience text not null default 'everyone'
  check (comment_audience in ('everyone', 'followers', 'author'));
alter table public.scheduled_things
  add column if not exists comment_audience text not null default 'everyone'
  check (comment_audience in ('everyone', 'followers', 'author'));

create or replace function public.can_comment_thing(_thing_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog
as $$
  select exists (
    select 1 from public.things t
    where t.id = _thing_id
      and (
        auth.uid() = t.user_id
        or t.comment_audience = 'everyone'
        or (t.comment_audience = 'followers' and exists (
          select 1 from public.follows f
          where f.follower_id = auth.uid() and f.followed_id = t.user_id
        ))
      )
  );
$$;
revoke all on function public.can_comment_thing(uuid) from public, anon;
grant execute on function public.can_comment_thing(uuid) to authenticated;

-- Restrictive: also applies to direct client inserts.
drop policy if exists "comments audience" on public.comments;
create policy "comments audience" on public.comments
  as restrictive for insert to authenticated
  with check (public.can_comment_thing(thing_id));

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
        when (select count(*) from public.things t
              where t.user_id = s.user_id and t.deleted_at is null
                and t.created_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc') >= 3
          then 'Daily limit of 3 Things was already reached.'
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
