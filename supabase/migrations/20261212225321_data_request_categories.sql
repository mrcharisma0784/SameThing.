-- Data export requests can list which kinds of data to include.
-- NULL means everything (older requests).
ALTER TABLE public.account_data_requests
  ADD COLUMN IF NOT EXISTS categories text[];
