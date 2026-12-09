-- Private "Saved" list: a user can bookmark any visible Thing and find it later on their profile.
create table if not exists public.thing_saves (
  user_id uuid not null references auth.users (id) on delete cascade,
  thing_id uuid not null references public.things (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, thing_id)
);

create index if not exists thing_saves_user_created_idx
  on public.thing_saves (user_id, created_at desc);

alter table public.thing_saves enable row level security;

-- Saves are private: only the owner can see or change their own rows.
drop policy if exists "thing_saves_select_own" on public.thing_saves;
create policy "thing_saves_select_own" on public.thing_saves
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists "thing_saves_insert_own" on public.thing_saves;
create policy "thing_saves_insert_own" on public.thing_saves
  for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists "thing_saves_delete_own" on public.thing_saves;
create policy "thing_saves_delete_own" on public.thing_saves
  for delete to authenticated using (auth.uid() = user_id);
