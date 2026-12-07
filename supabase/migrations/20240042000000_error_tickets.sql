-- Error tickets: every bug in the app (API routes, server rendering, the browser,
-- the AI evaluation pipeline) lands here as a ticket that admins can triage.
-- Repeats of the same error are grouped into ONE ticket via a fingerprint
-- computed in src/lib/logging/fingerprint.ts.

CREATE TABLE public.error_tickets (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  fingerprint          VARCHAR(64) NOT NULL UNIQUE,
  source               VARCHAR(20) NOT NULL
                         CHECK (source IN ('api', 'server_render', 'client', 'pipeline')),
  route                TEXT,
  message              TEXT NOT NULL,
  stack                TEXT,
  status               VARCHAR(20) NOT NULL DEFAULT 'open'
                         CHECK (status IN ('open', 'in_progress', 'resolved', 'ignored')),
  occurrence_count     INTEGER NOT NULL DEFAULT 1,
  affected_user_count  INTEGER NOT NULL DEFAULT 0,
  reopened_count       INTEGER NOT NULL DEFAULT 0,
  first_seen_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  admin_note           TEXT,
  resolved_at          TIMESTAMPTZ,
  resolved_by          UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Individual occurrences, for the detail view. Capped per ticket inside
-- report_error() (latest 50 kept), so a hot error cannot grow this table
-- without bound; the ticket's occurrence_count keeps the true total.
CREATE TABLE public.error_occurrences (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id   UUID NOT NULL REFERENCES public.error_tickets(id) ON DELETE CASCADE,
  user_id     UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  context     JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Distinct (ticket, user) pairs — lets affected_user_count stay exact even
-- though error_occurrences is trimmed.
CREATE TABLE public.error_ticket_users (
  ticket_id   UUID NOT NULL REFERENCES public.error_tickets(id) ON DELETE CASCADE,
  user_id     UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  PRIMARY KEY (ticket_id, user_id)
);

CREATE INDEX idx_error_tickets_status_last_seen ON public.error_tickets (status, last_seen_at DESC);
CREATE INDEX idx_error_tickets_last_seen ON public.error_tickets (last_seen_at DESC);
CREATE INDEX idx_error_occurrences_ticket_created ON public.error_occurrences (ticket_id, created_at DESC);

-- ---------------------------------------------------------------------------
-- RLS: admins read and triage; nobody writes directly except through
-- report_error() (service role only).
-- ---------------------------------------------------------------------------
ALTER TABLE public.error_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.error_occurrences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.error_ticket_users ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins read error tickets"
  ON public.error_tickets FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND role IN ('admin', 'super_admin')
    )
  );

CREATE POLICY "Admins triage error tickets"
  ON public.error_tickets FOR UPDATE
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

-- Admins may only change the triage columns — counters, fingerprint and the
-- error text itself stay owned by report_error().
REVOKE UPDATE ON public.error_tickets FROM authenticated, anon;
GRANT UPDATE (status, admin_note, resolved_at, resolved_by, updated_at)
  ON public.error_tickets TO authenticated;

CREATE POLICY "Admins read error occurrences"
  ON public.error_occurrences FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND role IN ('admin', 'super_admin')
    )
  );

CREATE POLICY "Admins read error ticket users"
  ON public.error_ticket_users FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND role IN ('admin', 'super_admin')
    )
  );

-- ---------------------------------------------------------------------------
-- report_error(): atomic upsert by fingerprint.
--   * new fingerprint      -> new 'open' ticket
--   * known, 'resolved'    -> reopened ('open'), reopened_count + 1
--   * known, 'ignored'     -> stays ignored, only counters move
--   * known, other status  -> status unchanged, counters move
-- Returns the ticket id.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.report_error(
  p_fingerprint TEXT,
  p_source      TEXT,
  p_route       TEXT,
  p_message     TEXT,
  p_stack       TEXT,
  p_user_id     UUID,
  p_context     JSONB
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ticket_id UUID;
  v_user_id   UUID;
  v_max_occurrences CONSTANT INTEGER := 50;
BEGIN
  INSERT INTO public.error_tickets AS t (fingerprint, source, route, message, stack)
  VALUES (
    left(p_fingerprint, 64),
    p_source,
    left(p_route, 500),
    left(COALESCE(NULLIF(p_message, ''), '(sans message)'), 2000),
    left(p_stack, 8000)
  )
  ON CONFLICT (fingerprint) DO UPDATE SET
    occurrence_count = t.occurrence_count + 1,
    last_seen_at     = now(),
    updated_at       = now(),
    -- keep the most recent stack: it reflects the currently deployed code
    stack            = COALESCE(EXCLUDED.stack, t.stack),
    status           = CASE WHEN t.status = 'resolved' THEN 'open' ELSE t.status END,
    reopened_count   = t.reopened_count + CASE WHEN t.status = 'resolved' THEN 1 ELSE 0 END,
    resolved_at      = CASE WHEN t.status = 'resolved' THEN NULL ELSE t.resolved_at END,
    resolved_by      = CASE WHEN t.status = 'resolved' THEN NULL ELSE t.resolved_by END
  RETURNING t.id INTO v_ticket_id;

  -- Only attach users that actually have a profile (FK safety).
  IF p_user_id IS NOT NULL THEN
    SELECT id INTO v_user_id FROM public.profiles WHERE id = p_user_id;
  END IF;

  IF v_user_id IS NOT NULL THEN
    INSERT INTO public.error_ticket_users (ticket_id, user_id)
    VALUES (v_ticket_id, v_user_id)
    ON CONFLICT DO NOTHING;

    IF FOUND THEN
      UPDATE public.error_tickets
      SET affected_user_count = affected_user_count + 1
      WHERE id = v_ticket_id;
    END IF;
  END IF;

  INSERT INTO public.error_occurrences (ticket_id, user_id, context)
  VALUES (v_ticket_id, v_user_id, COALESCE(p_context, '{}'::jsonb));

  DELETE FROM public.error_occurrences
  WHERE id IN (
    SELECT id FROM public.error_occurrences
    WHERE ticket_id = v_ticket_id
    ORDER BY created_at DESC
    OFFSET v_max_occurrences
  );

  RETURN v_ticket_id;
END;
$$;

-- Callable only with the service-role key (server code), never from a browser.
REVOKE ALL ON FUNCTION public.report_error(TEXT, TEXT, TEXT, TEXT, TEXT, UUID, JSONB)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.report_error(TEXT, TEXT, TEXT, TEXT, TEXT, UUID, JSONB)
  TO service_role;
