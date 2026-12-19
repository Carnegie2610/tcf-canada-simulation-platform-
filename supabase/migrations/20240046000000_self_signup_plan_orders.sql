-- Self-service sign-up + pending plan orders.
--
-- Students now create their own account (no admin approval). A fresh account has
-- no pack: quotas 0, no plan, no expiry. Every simulation is visible but locked
-- (verify_and_consume_quota already refuses when expires_at is NULL or remaining
-- is 0). To unlock, the student places a plan order, pays offline (WhatsApp /
-- Mobile Money) and an admin confirms it through confirm_plan_order(), which
-- writes the pack, the quotas and the commission rows in a single transaction.

-- ─── 1. Allow a student profile with no active plan ─────────────────────────
ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS chk_students_require_plan;

ALTER TABLE public.profiles
  ADD CONSTRAINT chk_students_require_plan
  CHECK (role != 'student' OR (
    ee_simulations_quota IS NOT NULL
    AND eo_simulations_quota IS NOT NULL
  ));

-- Collected at sign-up so the admin can reach the student about payment.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS phone VARCHAR(50);

-- Throttles the "resend confirmation email" endpoint.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS confirmation_sent_at TIMESTAMPTZ;

-- ─── 2. Plan catalogue (mirrors src/lib/plans.ts — a unit test keeps them equal)
CREATE OR REPLACE FUNCTION public.plan_meta(p_plan TEXT)
RETURNS TABLE (price INTEGER, commission INTEGER, ee_quota INTEGER, eo_quota INTEGER, days INTEGER, skill TEXT)
LANGUAGE sql IMMUTABLE AS $$
  SELECT c.price, c.commission, c.ee_quota, c.eo_quota, c.days, c.skill
  FROM (VALUES
    ('PLAN_2000',     2000,  700,  10, 0, 30, 'ee'),
    ('PLAN_3000',     3000,  1050, 20, 0, 30, 'ee'),
    ('PLAN_5000',     5000,  1750, 40, 0, 30, 'ee'),
    ('PLAN_10000',    10000, 3500, 80, 0, 60, 'ee'),
    ('PLAN_30000',    30000, 10500, 40, 0, 30, 'ee'),
    ('PLAN_EO_2000',  2000,  600,  0, 10, 30, 'eo'),
    ('PLAN_EO_3000',  3000,  900,  0, 15, 30, 'eo'),
    ('PLAN_EO_5000',  5000,  1500, 0, 25, 30, 'eo'),
    ('PLAN_EO_10000', 10000, 3000, 0, 50, 60, 'eo')
  ) AS c(plan, price, commission, ee_quota, eo_quota, days, skill)
  WHERE c.plan = p_plan;
$$;

-- ─── 3. Orders ──────────────────────────────────────────────────────────────
CREATE TABLE public.plan_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  plan_ee VARCHAR(50) CHECK (plan_ee IS NULL OR plan_ee IN (
    'PLAN_2000', 'PLAN_3000', 'PLAN_5000', 'PLAN_10000', 'PLAN_30000'
  )),
  plan_eo VARCHAR(50) CHECK (plan_eo IS NULL OR plan_eo IN (
    'PLAN_EO_2000', 'PLAN_EO_3000', 'PLAN_EO_5000', 'PLAN_EO_10000'
  )),
  -- FCFA has no subunit: whole francs, computed server-side from the catalogue.
  amount INTEGER NOT NULL CHECK (amount > 0),
  status VARCHAR(20) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'confirmed', 'cancelled')),
  reference VARCHAR(20) NOT NULL UNIQUE,
  confirmed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  confirmed_at TIMESTAMPTZ,
  cancelled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT plan_orders_has_a_pack CHECK (plan_ee IS NOT NULL OR plan_eo IS NOT NULL)
);

CREATE INDEX idx_plan_orders_status ON public.plan_orders (status, created_at DESC);
CREATE INDEX idx_plan_orders_user ON public.plan_orders (user_id, created_at DESC);

-- One open order per student: a new choice replaces the old one.
CREATE UNIQUE INDEX uq_plan_orders_one_pending
  ON public.plan_orders (user_id) WHERE status = 'pending';

ALTER TABLE public.plan_orders ENABLE ROW LEVEL SECURITY;

-- Students read their own orders. Inserts and cancellations go through API
-- routes (service role, Zod-validated); confirmation only through the function.
CREATE POLICY "Students read own plan orders"
  ON public.plan_orders FOR SELECT
  USING (user_id = auth.uid());

CREATE POLICY "Admins read plan orders"
  ON public.plan_orders FOR SELECT
  USING (
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role IN ('admin', 'super_admin'))
  );

CREATE POLICY "Admins update plan orders"
  ON public.plan_orders FOR UPDATE
  USING (
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role IN ('admin', 'super_admin'))
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role IN ('admin', 'super_admin'))
  );

-- ─── 4. Atomic confirmation ─────────────────────────────────────────────────
-- Called with the admin's own session (auth.uid() is the admin). Locks the
-- order, grants each pack bought, logs one payment row per pack at its own
-- price/commission, and marks the order confirmed — all or nothing.
--
-- A skill not in the order keeps its current pack and quota. The expiry is
-- never shortened: it becomes the later of the current one and now + the
-- longest pack bought.
CREATE OR REPLACE FUNCTION public.confirm_plan_order(p_order_id UUID)
RETURNS public.plan_orders
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin UUID := auth.uid();
  v_order public.plan_orders;
  v_profile public.profiles;
  v_ee RECORD;
  v_eo RECORD;
  v_days INTEGER := 0;
BEGIN
  IF v_admin IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.profiles WHERE id = v_admin AND role IN ('admin', 'super_admin')
  ) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_order FROM public.plan_orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'order_not_found' USING ERRCODE = 'P0002';
  END IF;
  IF v_order.status <> 'pending' THEN
    RAISE EXCEPTION 'order_not_pending' USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_order.user_id FOR UPDATE;

  IF v_order.plan_ee IS NOT NULL THEN
    SELECT * INTO v_ee FROM public.plan_meta(v_order.plan_ee);
    v_days := GREATEST(v_days, v_ee.days);
    UPDATE public.profiles
      SET assigned_plan_ee = v_order.plan_ee,
          ee_simulations_quota = v_ee.ee_quota,
          ee_simulations_remaining = v_ee.ee_quota
      WHERE id = v_order.user_id;
    INSERT INTO public.payments (user_id, student_name, student_email, plan, plan_price, commission, payment_status)
      VALUES (v_order.user_id, v_profile.full_name, v_profile.email, v_order.plan_ee, v_ee.price, v_ee.commission, 'confirmed');
  END IF;

  IF v_order.plan_eo IS NOT NULL THEN
    SELECT * INTO v_eo FROM public.plan_meta(v_order.plan_eo);
    v_days := GREATEST(v_days, v_eo.days);
    UPDATE public.profiles
      SET assigned_plan_eo = v_order.plan_eo,
          eo_simulations_quota = v_eo.eo_quota,
          eo_simulations_remaining = v_eo.eo_quota
      WHERE id = v_order.user_id;
    INSERT INTO public.payments (user_id, student_name, student_email, plan, plan_price, commission, payment_status)
      VALUES (v_order.user_id, v_profile.full_name, v_profile.email, v_order.plan_eo, v_eo.price, v_eo.commission, 'confirmed');
  END IF;

  UPDATE public.profiles
    SET expires_at = GREATEST(COALESCE(v_profile.expires_at, NOW()), NOW() + make_interval(days => v_days))
    WHERE id = v_order.user_id;

  UPDATE public.plan_orders
    SET status = 'confirmed', confirmed_by = v_admin, confirmed_at = NOW()
    WHERE id = p_order_id
    RETURNING * INTO v_order;

  RETURN v_order;
END;
$$;

REVOKE ALL ON FUNCTION public.confirm_plan_order(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.confirm_plan_order(UUID) TO authenticated;
