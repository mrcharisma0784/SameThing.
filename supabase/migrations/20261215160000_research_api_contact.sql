-- Applications no longer require a sign-in: the applicant leaves an email or phone number.
alter table public.api_access_requests
  add column if not exists contact text;
alter table public.api_access_requests
  alter column email drop not null;
update public.api_access_requests set contact = email where contact is null and email is not null;
create index if not exists api_access_requests_contact_idx
  on public.api_access_requests (contact);
