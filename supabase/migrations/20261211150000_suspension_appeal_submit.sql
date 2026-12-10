-- Atomically verify the current suspension and submit one appeal for that suspension.
-- Locking the profile serializes submissions with suspension changes and with one another.
CREATE OR REPLACE FUNCTION public.submit_suspension_appeal(
  p_user_id uuid,
  p_message text
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_suspended_until timestamptz;
  v_suspended_at timestamptz;
  v_suspension_reason text;
  v_banned_at timestamptz;
  v_suspension_started_at timestamptz;
  v_now timestamptz;
  v_appeal public.suspension_appeals%ROWTYPE;
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'APPEAL_USER_REQUIRED';
  END IF;
  IF p_message IS NULL OR char_length(btrim(p_message)) < 20 OR char_length(btrim(p_message)) > 1500 THEN
    RAISE EXCEPTION 'INVALID_APPEAL_MESSAGE';
  END IF;

  SELECT p.suspended_until, p.suspended_at, p.suspension_reason, p.banned_at
    INTO v_suspended_until, v_suspended_at, v_suspension_reason, v_banned_at
  FROM public.profiles AS p
  WHERE p.id = p_user_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'APPEAL_PROFILE_NOT_FOUND';
  END IF;
  IF v_banned_at IS NOT NULL THEN
    RAISE EXCEPTION 'APPEAL_BANNED_ACCOUNT';
  END IF;

  -- Read the clock after acquiring the row lock so a long wait cannot revive an expired suspension.
  v_now := clock_timestamp();
  IF v_suspended_until IS NULL OR v_suspended_until <= v_now THEN
    RAISE EXCEPTION 'APPEAL_NOT_ACTIVE';
  END IF;
  v_suspension_started_at := coalesce(v_suspended_at, v_suspended_until);

  INSERT INTO public.suspension_appeals (
    user_id,
    suspension_started_at,
    suspended_until_snapshot,
    suspension_reason_snapshot,
    message
  )
  VALUES (
    p_user_id,
    v_suspension_started_at,
    v_suspended_until,
    v_suspension_reason,
    btrim(p_message)
  )
  ON CONFLICT (user_id, suspension_started_at) DO NOTHING
  RETURNING * INTO v_appeal;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'APPEAL_ALREADY_SUBMITTED';
  END IF;

  RETURN jsonb_build_object(
    'id', v_appeal.id,
    'message', v_appeal.message,
    'status', v_appeal.status,
    'admin_response', v_appeal.admin_response,
    'created_at', v_appeal.created_at,
    'reviewed_at', v_appeal.reviewed_at,
    'suspension_started_at', v_appeal.suspension_started_at
  );
END;
$$;

REVOKE ALL ON FUNCTION public.submit_suspension_appeal(uuid, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_suspension_appeal(uuid, text)
  TO service_role;
