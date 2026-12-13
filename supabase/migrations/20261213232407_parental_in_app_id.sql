-- Parent ID is now sent from the child's own screen, so no email address or link token is needed.
-- Old rows keep both values; new rows leave them empty.
alter table public.parental_consents
  alter column parent_email drop not null,
  alter column token_hash drop not null;
