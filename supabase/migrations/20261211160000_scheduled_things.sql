-- Things a person has asked to post automatically at a later time.
create table if not exists public.scheduled_things (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  raw_text text not null check (char_length(raw_text) between 3 and 1000),
  title text not null,
  tags text[] not null,
  is_anonymous boolean not null default false,
  comments_closed boolean not null default false,
  visibility text not null default 'public' check (visibility in ('public', 'followers', 'private')),
  publish_at timestamptz not null,
  failed_reason text,
  created_at timestamptz not null default now()
);
create index if not exists scheduled_things_due_idx
  on public.scheduled_things (publish_at) where failed_reason is null;

-- Server-only: the browser never reads or writes this table directly.
alter table public.scheduled_things enable row level security;
revoke all on table public.scheduled_things from public, anon, authenticated;
grant all on table public.scheduled_things to service_role;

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
        is_anonymous, is_open_to_chat, comments_closed, visibility, safety_flag, hidden)
      values (s.user_id, s.raw_text, btrim(s.raw_text), s.title, coalesce(p.language, 'en'), s.tags,
        s.is_anonymous, coalesce(p.messages_open, false), s.comments_closed, s.visibility, false, false)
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
revoke execute on function public.publish_due_things() from public, anon, authenticated;
grant execute on function public.publish_due_things() to service_role;

-- Run every minute inside the database.
create extension if not exists pg_cron;
select cron.schedule('publish-scheduled-things', '* * * * *', 'select public.publish_due_things();');
