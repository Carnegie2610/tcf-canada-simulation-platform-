-- Student suggestions ("Vos suggestions"): students send ideas/feedback from
-- their dashboard; admins triage them from /admin/suggestions.

CREATE TABLE IF NOT EXISTS public.student_suggestions (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  category    TEXT NOT NULL
              CHECK (category IN ('contenu', 'fonctionnalite', 'correction_ia', 'tarifs', 'autre')),
  message     TEXT NOT NULL CHECK (char_length(message) BETWEEN 10 AND 2000),
  rating      SMALLINT NULL CHECK (rating BETWEEN 1 AND 5),
  status      TEXT NOT NULL DEFAULT 'new'
              CHECK (status IN ('new', 'reviewed', 'planned', 'done', 'declined')),
  admin_note  TEXT NULL CHECK (admin_note IS NULL OR char_length(admin_note) <= 2000),
  reviewed_by UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Admin board: filter by status, newest first.
CREATE INDEX IF NOT EXISTS student_suggestions_status_created_idx
  ON public.student_suggestions (status, created_at DESC);
-- Student list + per-user daily rate limit.
CREATE INDEX IF NOT EXISTS student_suggestions_user_created_idx
  ON public.student_suggestions (user_id, created_at DESC);

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.student_suggestions_touch_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS student_suggestions_touch_updated_at ON public.student_suggestions;
CREATE TRIGGER student_suggestions_touch_updated_at
  BEFORE UPDATE ON public.student_suggestions
  FOR EACH ROW EXECUTE FUNCTION public.student_suggestions_touch_updated_at();

-- Daily limit enforced in the database too, so it also holds for inserts made
-- straight through PostgREST with the anon key (bypassing our API route).
-- Keep the limit in sync with SUGGESTION_LIMITS.perDay in src/lib/suggestions.ts.
CREATE OR REPLACE FUNCTION public.student_suggestions_rate_limit()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  recent_count INTEGER;
BEGIN
  -- Serialise concurrent inserts of the same student so two requests cannot
  -- both slip under the limit.
  PERFORM pg_advisory_xact_lock(hashtext('student_suggestions:' || NEW.user_id::text));

  SELECT COUNT(*) INTO recent_count
  FROM public.student_suggestions
  WHERE user_id = NEW.user_id
    AND created_at > NOW() - INTERVAL '24 hours';

  IF recent_count >= 5 THEN
    RAISE EXCEPTION 'suggestion_rate_limited' USING ERRCODE = 'P0001';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS student_suggestions_rate_limit ON public.student_suggestions;
CREATE TRIGGER student_suggestions_rate_limit
  BEFORE INSERT ON public.student_suggestions
  FOR EACH ROW EXECUTE FUNCTION public.student_suggestions_rate_limit();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

ALTER TABLE public.student_suggestions ENABLE ROW LEVEL SECURITY;

-- Students insert their own suggestion only, always as a fresh 'new' one.
CREATE POLICY "Students insert own suggestions"
  ON public.student_suggestions FOR INSERT
  WITH CHECK (
    auth.uid() = user_id
    AND status = 'new'
    AND admin_note IS NULL
    AND reviewed_by IS NULL
  );

-- Students read their own suggestions (to follow the status).
CREATE POLICY "Students read own suggestions"
  ON public.student_suggestions FOR SELECT
  USING (auth.uid() = user_id);

-- Admins read everything.
CREATE POLICY "Admins read all suggestions"
  ON public.student_suggestions FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND role IN ('admin', 'super_admin')
    )
  );

-- Admins triage (status / note).
CREATE POLICY "Admins update suggestions"
  ON public.student_suggestions FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND role IN ('admin', 'super_admin')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND role IN ('admin', 'super_admin')
    )
  );

-- Column-level guard on top of RLS: nobody rewrites a student's message,
-- category, rating or author through the API — admins only touch triage fields.
REVOKE UPDATE, DELETE ON public.student_suggestions FROM anon, authenticated;
GRANT UPDATE (status, admin_note, reviewed_by) ON public.student_suggestions TO authenticated;
