-- Per-Thing audience: everyone, followers only, or only the author.
ALTER TABLE public.things
  ADD COLUMN IF NOT EXISTS visibility text NOT NULL DEFAULT 'public'
  CHECK (visibility IN ('public', 'followers', 'private'));

-- Create this before the read helper so removed content is never briefly exposed.
-- The later bulk-moderation migration retains its IF NOT EXISTS for safe standalone use.
ALTER TABLE public.things
  ADD COLUMN IF NOT EXISTS moderation_removed_at timestamptz;

CREATE INDEX IF NOT EXISTS things_visibility_idx ON public.things (visibility);

-- Remove every known permissive SELECT policy that could OR-open private or removed rows.
DROP POLICY IF EXISTS "things hidden owner or mod" ON public.things;
DROP POLICY IF EXISTS "things visible read" ON public.things;
DROP POLICY IF EXISTS "things public read" ON public.things;
DROP POLICY IF EXISTS "comments hidden owner or mod" ON public.comments;
DROP POLICY IF EXISTS "comments visible read" ON public.comments;
DROP POLICY IF EXISTS "comments public read" ON public.comments;

-- Internal helper: client roles cannot call it directly and probe block relationships.
-- It is called by can_read_thing as the function owner; the viewer is always auth.uid().
-- Anonymous viewers have no block relationship and may read public content.
CREATE OR REPLACE FUNCTION public.thing_viewer_not_blocked(_target_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT _target_user_id IS NOT NULL
    AND (
      auth.uid() IS NULL
      OR NOT EXISTS (
        SELECT 1
        FROM public.blocks AS b
        WHERE (b.blocker_id = auth.uid() AND b.blocked_id = _target_user_id)
           OR (b.blocker_id = _target_user_id AND b.blocked_id = auth.uid())
      )
    );
$$;
REVOKE ALL ON FUNCTION public.thing_viewer_not_blocked(uuid) FROM PUBLIC, anon, authenticated;

-- Single source of truth for direct Thing reads and comment-parent visibility.
-- It deliberately excludes soft-deleted and moderation-removed Things for all client roles.
CREATE OR REPLACE FUNCTION public.can_read_thing(_thing_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.things AS t
    WHERE t.id = _thing_id
      AND t.deleted_at IS NULL
      AND t.moderation_removed_at IS NULL
      AND (
        auth.uid() = t.user_id
        OR (
          public.thing_viewer_not_blocked(t.user_id)
          AND (
            public.has_role(auth.uid(), 'moderator')
            OR public.has_role(auth.uid(), 'admin')
            OR (
              t.hidden = false
              AND (
                t.visibility = 'public'
                OR (
                  t.visibility = 'followers'
                  AND EXISTS (
                    SELECT 1
                    FROM public.follows AS f
                    WHERE f.follower_id = auth.uid() AND f.followed_id = t.user_id
                  )
                )
              )
            )
          )
        )
      )
  );
$$;
REVOKE ALL ON FUNCTION public.can_read_thing(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.can_read_thing(uuid) TO anon, authenticated;

-- All client reads use the shared gate; service_role admin functions bypass RLS as before.
CREATE POLICY "things public read" ON public.things
  FOR SELECT TO anon, authenticated
  USING (public.can_read_thing(id));

-- A comment is readable only when its parent Thing is readable by this viewer.
-- Preserve the existing hidden-comment, author, and moderator rules within that boundary.
CREATE POLICY "comments public read" ON public.comments
  FOR SELECT TO anon, authenticated
  USING (
    public.can_read_thing(thing_id)
    AND (
      hidden = false
      OR auth.uid() = user_id
      OR public.has_role(auth.uid(), 'moderator')
      OR public.has_role(auth.uid(), 'admin')
    )
  );
