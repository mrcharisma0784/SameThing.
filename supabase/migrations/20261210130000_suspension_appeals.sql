-- Appeals against a time-limited account suspension.
-- One appeal per suspension (keyed by the suspension's start time). Service-role only: the app
-- reads and writes this table through server functions, never directly from the browser.
create table if not exists public.suspension_appeals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  suspension_started_at timestamptz not null,
  suspended_until_snapshot timestamptz,
  suspension_reason_snapshot text,
  message text not null check (char_length(message) between 20 and 1500),
  status text not null default 'pending' check (status in ('pending', 'approved', 'denied')),
  admin_response text,
  reviewed_by text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, suspension_started_at)
);

create index if not exists suspension_appeals_status_created_idx
  on public.suspension_appeals (status, created_at);

alter table public.suspension_appeals enable row level security;
revoke all on table public.suspension_appeals from public, anon, authenticated;
grant all on table public.suspension_appeals to service_role;

-- Resolve an appeal and, on approval, clear only the suspension it refers to.
-- Lock order is appeal then profile. The function call is one transaction, so a conflict
-- or failed final appeal update rolls back the profile change as well.
create or replace function public.admin_resolve_suspension_appeal(
  p_appeal_id uuid,
  p_decision text,
  p_response text,
  p_reviewed_by text
) returns uuid
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  v_appeal public.suspension_appeals%rowtype;
  v_suspended_until timestamptz;
  v_suspended_at timestamptz;
  v_user_id uuid;
  v_updated integer;
begin
  if p_decision is null or p_decision not in ('approved', 'denied') then
    raise exception 'INVALID_APPEAL_DECISION';
  end if;
  if p_response is not null and char_length(p_response) > 1000 then
    raise exception 'INVALID_APPEAL_RESPONSE';
  end if;
  if p_decision = 'denied' and char_length(btrim(coalesce(p_response, ''))) < 3 then
    raise exception 'APPEAL_DENIAL_REASON_REQUIRED';
  end if;
  if p_reviewed_by is null or char_length(btrim(p_reviewed_by)) = 0 then
    raise exception 'APPEAL_REVIEWER_REQUIRED';
  end if;

  select a.* into v_appeal
  from public.suspension_appeals as a
  where a.id = p_appeal_id
  for update;
  if not found then raise exception 'APPEAL_NOT_FOUND'; end if;
  if v_appeal.status <> 'pending' then raise exception 'APPEAL_ALREADY_DECIDED'; end if;

  if p_decision = 'approved' then
    select p.suspended_until, p.suspended_at
      into v_suspended_until, v_suspended_at
    from public.profiles as p
    where p.id = v_appeal.user_id
    for update;
    if not found then raise exception 'APPEAL_PROFILE_NOT_FOUND'; end if;

    -- Preserve the existing stale-appeal guard, now protected by the profile row lock.
    if v_suspended_until is not null
       and coalesce(v_suspended_at, v_suspended_until)
           is distinct from v_appeal.suspension_started_at then
      raise exception 'APPEAL_STALE_SUSPENSION';
    end if;

    update public.profiles
    set suspended_until = null,
        suspended_at = null,
        suspension_reason = null
    where id = v_appeal.user_id;
    get diagnostics v_updated = row_count;
    if v_updated <> 1 then raise exception 'APPEAL_PROFILE_UPDATE_FAILED'; end if;
  end if;

  update public.suspension_appeals
  set status = p_decision,
      admin_response = nullif(p_response, ''),
      reviewed_by = p_reviewed_by,
      reviewed_at = statement_timestamp()
  where id = p_appeal_id
    and status = 'pending'
  returning user_id into v_user_id;
  if not found then raise exception 'APPEAL_ALREADY_DECIDED'; end if;

  return v_user_id;
end;
$$;

revoke all on function public.admin_resolve_suspension_appeal(uuid, text, text, text)
  from public, anon, authenticated;
grant execute on function public.admin_resolve_suspension_appeal(uuid, text, text, text)
  to service_role;
