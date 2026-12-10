-- 1) New-device sign-in alerts -------------------------------------------------
-- One row per browser/device a user has signed in from. Written by the server only.
create table if not exists public.known_devices (
  user_id uuid not null references auth.users(id) on delete cascade,
  device_key text not null,
  user_agent text,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  primary key (user_id, device_key)
);
REVOKE ALL ON TABLE public.known_devices FROM PUBLIC, anon, authenticated;
alter table public.known_devices enable row level security;
grant all on public.known_devices to service_role;

-- 2) Moderator bulk actions with undo -----------------------------------------
-- A Thing removed by a moderator never shows in the owner's archive and can't be restored by them.
alter table public.things add column if not exists moderation_removed_at timestamptz;

create table if not exists public.admin_bulk_actions (
  id uuid primary key default gen_random_uuid(),
  action text not null check (action in ('hide', 'unhide', 'remove')),
  actor text not null,
  description text not null default '',
  item_count integer not null default 0,
  -- Before/after state of every affected Thing, used by guarded undo.
  snapshot jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  undone_at timestamptz
);
REVOKE ALL ON TABLE public.admin_bulk_actions FROM PUBLIC, anon, authenticated;
alter table public.admin_bulk_actions enable row level security;
grant all on public.admin_bulk_actions to service_role;
create index if not exists admin_bulk_actions_created_idx on public.admin_bulk_actions (created_at desc);


-- Atomic bulk apply: snapshot and Thing changes commit (or roll back) together.
-- Snapshot entries have the stable shape {id, before:{...}, after:{...}}.
create or replace function public.admin_bulk_apply(
  p_action text,
  p_ids uuid[],
  p_before jsonb,
  p_actor text,
  p_description text
) returns uuid
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  v_id uuid;
  v_input jsonb;
  v_row public.things%rowtype;
  v_before jsonb;
  v_after jsonb;
  v_snapshot jsonb := '[]'::jsonb;
  v_batch_id uuid;
  v_paused boolean;
  v_seen integer := 0;
  v_updated integer := 0;
begin
  if p_action is null or p_action not in ('hide', 'unhide', 'remove')
     or p_ids is null or cardinality(p_ids) < 1 or cardinality(p_ids) > 500
     or p_before is null or jsonb_typeof(p_before) <> 'array'
     or jsonb_array_length(p_before) <> cardinality(p_ids)
     or p_actor is null or length(p_actor) = 0
     or p_description is null then
    raise exception 'Invalid bulk moderation input';
  end if;
  if (select count(distinct x) from unnest(p_ids) as u(x)) <> cardinality(p_ids) then
    raise exception 'Duplicate Thing IDs are not allowed';
  end if;

  -- Lock the complete target set in deterministic order before validating or writing.
  for v_id in select x from unnest(p_ids) as u(x) order by x loop
    select t.* into v_row from public.things as t where t.id = v_id for update;
    if not found then raise exception 'Bulk target set changed; preview again'; end if;
    select e into v_input from jsonb_array_elements(p_before) as a(e) where e->>'id' = v_id::text;
    if not found then raise exception 'Prior-state snapshot does not match target set'; end if;
    v_before := jsonb_build_object(
      'hidden', v_row.hidden,
      'paused_hidden', coalesce(v_row.paused_hidden, false),
      'deleted_at', v_row.deleted_at,
      'moderation_removed_at', v_row.moderation_removed_at
    );
    if (jsonb_typeof(v_input) <> 'object'
       or (v_input->>'hidden')::boolean is distinct from v_row.hidden
       or coalesce((v_input->>'paused_hidden')::boolean, false) is distinct from coalesce(v_row.paused_hidden, false)
       or (v_input->>'deleted_at')::timestamptz is distinct from v_row.deleted_at
       or (v_input->>'moderation_removed_at')::timestamptz is distinct from v_row.moderation_removed_at) then
      raise exception 'Thing state changed since preview; preview again';
    end if;
    if p_action = 'hide' and (v_row.hidden is distinct from false or v_row.deleted_at is not null) then
      raise exception 'Thing no longer matches hide action';
    elsif p_action = 'unhide' and (v_row.hidden is distinct from true or v_row.deleted_at is not null) then
      raise exception 'Thing no longer matches unhide action';
    elsif p_action = 'remove' and v_row.deleted_at is not null then
      raise exception 'Thing no longer matches remove action';
    end if;
    v_seen := v_seen + 1;
  end loop;
  if v_seen <> cardinality(p_ids) then raise exception 'Bulk target count changed'; end if;

  insert into public.admin_bulk_actions(action, actor, description, item_count, snapshot)
  values (p_action, p_actor, p_description, cardinality(p_ids), '[]'::jsonb)
  returning id into v_batch_id;

  for v_id in select x from unnest(p_ids) as u(x) order by x loop
    select t.* into strict v_row from public.things as t where t.id = v_id;
    v_before := jsonb_build_object(
      'hidden', v_row.hidden,
      'paused_hidden', coalesce(v_row.paused_hidden, false),
      'deleted_at', v_row.deleted_at,
      'moderation_removed_at', v_row.moderation_removed_at
    );
    if p_action = 'hide' then
      update public.things set hidden = true, paused_hidden = false where id = v_id;
    elsif p_action = 'remove' then
      update public.things set deleted_at = statement_timestamp(), moderation_removed_at = statement_timestamp() where id = v_id;
    else
      select exists (select 1 from public.profiles as p where p.id = v_row.user_id and p.paused_at is not null) into v_paused;
      if v_paused then
        update public.things set hidden = true, paused_hidden = true where id = v_id;
      else
        update public.things set hidden = false, paused_hidden = false where id = v_id;
      end if;
    end if;
    get diagnostics v_updated = row_count;
    if v_updated <> 1 then raise exception 'Bulk target update failed'; end if;
    select t.* into strict v_row from public.things as t where t.id = v_id;
    v_after := jsonb_build_object(
      'hidden', v_row.hidden,
      'paused_hidden', coalesce(v_row.paused_hidden, false),
      'deleted_at', v_row.deleted_at,
      'moderation_removed_at', v_row.moderation_removed_at
    );
    v_snapshot := v_snapshot || jsonb_build_array(jsonb_build_object('id', v_id, 'before', v_before, 'after', v_after));
  end loop;
  update public.admin_bulk_actions set snapshot = v_snapshot where id = v_batch_id;
  return v_batch_id;
end;
$$;

-- Atomic undo: claim, validate every post-state, restore, and mark undone together.
create or replace function public.admin_bulk_undo(p_batch_id uuid)
returns integer
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  v_batch public.admin_bulk_actions%rowtype;
  v_entry jsonb;
  v_id uuid;
  v_row public.things%rowtype;
  v_count integer := 0;
  v_updated integer := 0;
begin
  select b.* into v_batch from public.admin_bulk_actions as b
    where b.id = p_batch_id for update;
  if not found then raise exception 'Batch not found'; end if;
  if v_batch.undone_at is not null then raise exception 'Bulk batch was already undone'; end if;
  if v_batch.created_at < statement_timestamp() - interval '24 hours' then
    raise exception 'Undo is only available for 24 hours';
  end if;
  if jsonb_typeof(v_batch.snapshot) <> 'array'
     or jsonb_array_length(v_batch.snapshot) <> v_batch.item_count
     or v_batch.item_count < 1 or v_batch.item_count > 500 then
    raise exception 'Bulk batch snapshot is invalid';
  end if;

  -- Lock every affected Thing first; any stale row aborts the entire transaction.
  for v_entry in select e from jsonb_array_elements(v_batch.snapshot) as a(e) order by (e->>'id')::uuid loop
    v_id := (v_entry->>'id')::uuid;
    if jsonb_typeof(v_entry) is distinct from 'object'
       or jsonb_typeof(v_entry->'before') is distinct from 'object'
       or jsonb_typeof(v_entry->'after') is distinct from 'object' then
      raise exception 'Bulk batch snapshot shape is invalid';
    end if;
    select t.* into v_row from public.things as t where t.id = v_id for update;
    if not found then raise exception 'Thing changed or was removed; undo cannot proceed'; end if;
    if v_row.hidden is distinct from (v_entry->'after'->>'hidden')::boolean
       or coalesce(v_row.paused_hidden, false) is distinct from coalesce((v_entry->'after'->>'paused_hidden')::boolean, false)
       or v_row.deleted_at is distinct from (v_entry->'after'->>'deleted_at')::timestamptz
       or v_row.moderation_removed_at is distinct from (v_entry->'after'->>'moderation_removed_at')::timestamptz then
      raise exception 'Thing state changed after moderation; undo cannot overwrite it';
    end if;
    v_count := v_count + 1;
  end loop;
  if v_count <> v_batch.item_count then raise exception 'Bulk batch item count is invalid'; end if;

  for v_entry in select e from jsonb_array_elements(v_batch.snapshot) as a(e) order by (e->>'id')::uuid loop
    v_id := (v_entry->>'id')::uuid;
    update public.things set
      hidden = (v_entry->'before'->>'hidden')::boolean,
      paused_hidden = (v_entry->'before'->>'paused_hidden')::boolean,
      deleted_at = (v_entry->'before'->>'deleted_at')::timestamptz,
      moderation_removed_at = (v_entry->'before'->>'moderation_removed_at')::timestamptz
    where id = v_id;
    get diagnostics v_updated = row_count;
    if v_updated <> 1 then raise exception 'Thing restore failed; undo rolled back'; end if;
  end loop;
  if v_batch.action <> 'unhide' then
    delete from public.system_messages where meta->>'bulk_action_id' = p_batch_id::text;
  end if;
  update public.admin_bulk_actions set undone_at = statement_timestamp()
    where id = p_batch_id and undone_at is null;
  if not found then raise exception 'Bulk batch undo claim was lost'; end if;
  return v_count;
end;
$$;

-- Functions are callable only through the server's service-role client.
revoke all on function public.admin_bulk_apply(text, uuid[], jsonb, text, text) from public, anon, authenticated;
revoke all on function public.admin_bulk_undo(uuid) from public, anon, authenticated;
grant execute on function public.admin_bulk_apply(text, uuid[], jsonb, text, text) to service_role;
grant execute on function public.admin_bulk_undo(uuid) to service_role;
