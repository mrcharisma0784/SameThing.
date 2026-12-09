-- 1) Session security --------------------------------------------------------
-- Lets a signed-in user see and revoke their own Supabase Auth sessions.
-- auth.sessions is not exposed through PostgREST, so these SECURITY DEFINER
-- functions are the only door, and both are scoped to auth.uid().

create or replace function public.list_my_sessions()
returns table (
  id uuid,
  created_at timestamptz,
  last_active_at timestamptz,
  user_agent text,
  ip text,
  is_current boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    s.id,
    s.created_at,
    coalesce(s.refreshed_at::timestamptz, s.updated_at, s.created_at) as last_active_at,
    s.user_agent,
    host(s.ip) as ip,
    s.id = nullif(auth.jwt() ->> 'session_id', '')::uuid as is_current
  from auth.sessions s
  where s.user_id = auth.uid()
    and (s.not_after is null or s.not_after > now())
  order by 3 desc;
$$;

create or replace function public.revoke_my_session(_session_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_sid uuid := nullif(auth.jwt() ->> 'session_id', '')::uuid;
  removed integer;
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;
  if _session_id = current_sid then
    raise exception 'use sign out for the current session';
  end if;
  -- refresh_tokens rows cascade with the session, so the device can no longer refresh.
  delete from auth.sessions where id = _session_id and user_id = auth.uid();
  get diagnostics removed = row_count;
  return removed > 0;
end;
$$;

revoke all on function public.list_my_sessions() from public, anon;
revoke all on function public.revoke_my_session(uuid) from public, anon;
grant execute on function public.list_my_sessions() to authenticated;
grant execute on function public.revoke_my_session(uuid) to authenticated;

-- 2) Safe retry for posting ---------------------------------------------------
-- The client sends one random id per post attempt. If the connection drops after
-- the server stored the Thing, a retry with the same id returns the stored Thing
-- instead of creating a second one.

alter table public.things add column if not exists client_request_id uuid;

create unique index if not exists things_user_client_request_uidx
  on public.things (user_id, client_request_id)
  where client_request_id is not null;
