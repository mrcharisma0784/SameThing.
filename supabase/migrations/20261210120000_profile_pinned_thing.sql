-- One Thing per person can be pinned to the top of their public profile.
-- If the Thing is ever hard-deleted the pin simply clears itself.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS pinned_thing_id uuid REFERENCES public.things(id) ON DELETE SET NULL;

COMMENT ON COLUMN public.profiles.pinned_thing_id IS
  'Thing shown first on the public profile. Written only by the server (service role); must be an owned, public Thing.';
