-- Per-user feed preferences: "Interested" / "Not interested" in a post, an account or a topic.
-- Private to the owner. target_id holds a uuid (thing / quote / account) or the tag text (topic).
create table if not exists public.content_interests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('interested', 'not_interested')),
  target_type text not null check (target_type in ('thing', 'quote', 'account', 'topic')),
  target_id text not null check (char_length(target_id) between 1 and 80),
  label text check (label is null or char_length(label) <= 120),
  created_at timestamptz not null default now(),
  unique (user_id, target_type, target_id)
);

create index if not exists content_interests_user_created_idx
  on public.content_interests (user_id, created_at desc);

alter table public.content_interests enable row level security;

drop policy if exists "content_interests_select_own" on public.content_interests;
create policy "content_interests_select_own" on public.content_interests
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists "content_interests_insert_own" on public.content_interests;
create policy "content_interests_insert_own" on public.content_interests
  for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists "content_interests_update_own" on public.content_interests;
create policy "content_interests_update_own" on public.content_interests
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "content_interests_delete_own" on public.content_interests;
create policy "content_interests_delete_own" on public.content_interests
  for delete to authenticated using (auth.uid() = user_id);
