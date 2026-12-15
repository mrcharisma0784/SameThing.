-- Star rating (1-5) sent with feedback. Older feedback has no rating.
ALTER TABLE public.feedback
  ADD COLUMN IF NOT EXISTS rating smallint CHECK (rating BETWEEN 1 AND 5);
