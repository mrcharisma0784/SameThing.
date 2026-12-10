-- Feed layout preference, synced across the user's devices.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS feed_density text
  CHECK (feed_density IS NULL OR feed_density IN ('standard', 'comfortable', 'compact'));
