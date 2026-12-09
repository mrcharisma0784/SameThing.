-- Time-limited account suspension set by admins (separate from a permanent ban).
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS suspended_until timestamptz,
  ADD COLUMN IF NOT EXISTS suspended_at timestamptz,
  ADD COLUMN IF NOT EXISTS suspension_reason text;

-- Reassert the private-column boundary after adding suspension metadata. Existing browser
-- profile edits remain limited to the explicit allowlist from the preceding migration.
REVOKE SELECT ON TABLE public.profiles FROM PUBLIC, anon, authenticated;
REVOKE SELECT (suspended_until, suspended_at, suspension_reason)
  ON TABLE public.profiles FROM PUBLIC, anon, authenticated;
GRANT SELECT (id, username, emoji, bio, language, rare_thing_count)
  ON TABLE public.profiles TO anon, authenticated;
REVOKE UPDATE ON TABLE public.profiles FROM PUBLIC, anon, authenticated;
REVOKE UPDATE (suspended_until, suspended_at, suspension_reason)
  ON TABLE public.profiles FROM PUBLIC, anon, authenticated;
GRANT UPDATE (allow_mentions, language, notification_prefs, notification_retention_hours)
  ON TABLE public.profiles TO authenticated;
