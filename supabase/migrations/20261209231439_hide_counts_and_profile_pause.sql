-- Thing owners can hide like and vote counts from other people.
ALTER TABLE public.things
  ADD COLUMN IF NOT EXISTS hide_likes boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS hide_votes boolean NOT NULL DEFAULT false;

-- Temporary profile pause: nothing is deleted, content is hidden until the next sign-in.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS paused_at timestamptz;

-- Marks rows hidden by a pause (not moderation) so resuming restores only pause-hidden rows.
ALTER TABLE public.things   ADD COLUMN IF NOT EXISTS paused_hidden boolean NOT NULL DEFAULT false;
ALTER TABLE public.quotes   ADD COLUMN IF NOT EXISTS paused_hidden boolean NOT NULL DEFAULT false;
ALTER TABLE public.comments ADD COLUMN IF NOT EXISTS paused_hidden boolean NOT NULL DEFAULT false;

-- Keep moderation and pause state server-managed. App writes use the service role.
REVOKE INSERT, UPDATE, DELETE ON TABLE public.things, public.quotes, public.comments
  FROM PUBLIC, anon, authenticated;

-- Counts are conditionally private, so clients must receive them only through redacting
-- server functions. Revoke both table and legacy column grants before re-granting safe fields.
REVOKE SELECT ON TABLE public.things FROM PUBLIC, anon, authenticated;
REVOKE SELECT (
  hidden, raw_text, report_count, safety_flag, rare_locked_at, similarity_score,
  same_count, nah_count, total_votes, like_count
) ON TABLE public.things FROM PUBLIC, anon, authenticated;
GRANT SELECT (
  id, simplified_text, title, language, tags, is_anonymous, is_open_to_chat,
  comments_closed, comment_count, is_rare_thing, created_at,
  updated_at, share_palette, share_font
) ON TABLE public.things TO anon, authenticated;

-- Profile lifecycle and moderation fields stay private; preserve the app's narrow browser edits.
REVOKE SELECT ON TABLE public.profiles FROM PUBLIC, anon, authenticated;
REVOKE SELECT (paused_at) ON TABLE public.profiles FROM PUBLIC, anon, authenticated;
GRANT SELECT (id, username, emoji, bio, language, rare_thing_count)
  ON TABLE public.profiles TO anon, authenticated;
REVOKE INSERT, DELETE ON TABLE public.profiles FROM PUBLIC, anon, authenticated;
REVOKE UPDATE ON TABLE public.profiles FROM PUBLIC, anon, authenticated;
REVOKE UPDATE (paused_at) ON TABLE public.profiles FROM PUBLIC, anon, authenticated;
GRANT UPDATE (allow_mentions, language, notification_prefs, notification_retention_hours)
  ON TABLE public.profiles TO authenticated;

-- Likes are written/read by service-role server functions; prevent counting individual rows
-- through the Data API even if a deployment has default grants on this optional legacy table.
DO $$
BEGIN
  IF to_regclass('public.thing_likes') IS NOT NULL THEN
    EXECUTE 'REVOKE ALL PRIVILEGES ON TABLE public.thing_likes FROM PUBLIC, anon, authenticated';
  END IF;
END;
$$;
