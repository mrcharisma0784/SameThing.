-- Parent ID check: the photo waits in a private bucket until an admin decides, then it is deleted.
alter table public.parental_consents drop constraint if exists parental_consents_status_check;
alter table public.parental_consents
  add constraint parental_consents_status_check
  check (status in ('pending', 'review', 'approved', 'denied'));
alter table public.parental_consents
  add column if not exists submitted_at timestamptz,
  add column if not exists reject_reason text;

-- No storage policies on purpose: only the service role can read or write.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('parent-ids', 'parent-ids', false, 3145728, array['image/jpeg'])
on conflict (id) do update
  set public = false, file_size_limit = 3145728, allowed_mime_types = array['image/jpeg'];
