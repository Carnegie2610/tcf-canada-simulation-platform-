-- Catch-up for commission payout tracking on /admin/commissions.
--
-- Combines 20240043000000_commission_payouts.sql and
-- 20240047000000_payout_receipt_confirmation.sql in a re-runnable form, for a
-- database where one or both were never applied. Where both already exist it
-- changes nothing, and it never deletes data.

BEGIN;

-- Commission payouts: records each settlement of the developer's principal
-- commission (EO 30% / EE+Mix 35%, already stored per row in payments.commission)
-- and stamps every payment it covered, so the admin dashboard can show exactly
-- what is still owed instead of only all-time totals.

-- ─── 1. Payouts table ────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.commission_payouts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  -- FCFA has no subunit: amounts are whole francs.
  amount INTEGER NOT NULL CHECK (amount > 0),
  eo_amount INTEGER NOT NULL DEFAULT 0 CHECK (eo_amount >= 0),
  ee_amount INTEGER NOT NULL DEFAULT 0 CHECK (ee_amount >= 0),
  payment_count INTEGER NOT NULL CHECK (payment_count > 0),
  payee_email VARCHAR(255) NOT NULL,
  payment_method VARCHAR(20) NOT NULL
    CHECK (payment_method IN ('mtn_momo', 'orange_money', 'bank_transfer', 'cash', 'other')),
  transaction_reference VARCHAR(100) NOT NULL,
  note TEXT CHECK (note IS NULL OR char_length(note) <= 500),
  -- Oldest / newest created_at among the payments this payout settled.
  period_start TIMESTAMPTZ NOT NULL,
  period_end TIMESTAMPTZ NOT NULL,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT commission_payouts_reference_unique UNIQUE (transaction_reference),
  CONSTRAINT commission_payouts_split_matches CHECK (eo_amount + ee_amount = amount),
  CONSTRAINT commission_payouts_period_order CHECK (period_start <= period_end)
);

CREATE INDEX IF NOT EXISTS idx_commission_payouts_created_at
  ON public.commission_payouts (created_at DESC);

-- ─── 2. Link payments to the payout that settled them ───────────────────────
-- RESTRICT: a payout that has settled payments can't be deleted out from under them.
ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS payout_id UUID REFERENCES public.commission_payouts(id) ON DELETE RESTRICT;

CREATE INDEX IF NOT EXISTS idx_payments_payout_id ON public.payments (payout_id);

-- The "what is still owed" query: confirmed payments with no payout yet.
CREATE INDEX IF NOT EXISTS idx_payments_unsettled
  ON public.payments (created_at)
  WHERE payout_id IS NULL AND payment_status = 'confirmed';

-- ─── 3. RLS: super_admin read-only; writes only through settle_commissions() ─
ALTER TABLE public.commission_payouts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Super admin reads commission payouts" ON public.commission_payouts;
CREATE POLICY "Super admin reads commission payouts" ON public.commission_payouts
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'super_admin'
    )
  );

REVOKE INSERT, UPDATE, DELETE ON public.commission_payouts FROM anon, authenticated;

-- ─── 4. Atomic settlement ────────────────────────────────────────────────────
-- Settles exactly the payments the admin saw on screen, or nothing at all.
--
-- All currently-unsettled confirmed payments are locked (FOR UPDATE), then the
-- set the admin saw (p_payment_ids) and the amount they confirmed
-- (p_expected_amount) must match the locked state EXACTLY. If a payment was
-- registered, confirmed or settled by someone else while the modal was open, the
-- call fails with 'payments_changed' and the admin refreshes: a payment is never
-- silently included in or left out of a payout. A double-click on "Confirmer"
-- fails the same way, because the first call already settled those rows.
CREATE OR REPLACE FUNCTION public.settle_commissions(
  p_payment_ids UUID[],
  p_expected_amount INTEGER,
  p_payee_email TEXT,
  p_payment_method TEXT,
  p_transaction_reference TEXT,
  p_note TEXT,
  p_created_by UUID
)
RETURNS public.commission_payouts
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_locked_ids UUID[];
  v_total NUMERIC;
  v_eo NUMERIC;
  v_ee NUMERIC;
  v_count INTEGER;
  v_period_start TIMESTAMPTZ;
  v_period_end TIMESTAMPTZ;
  v_requested_ids UUID[];
  v_payout public.commission_payouts;
BEGIN
  IF p_payment_ids IS NULL OR cardinality(p_payment_ids) = 0 THEN
    RAISE EXCEPTION 'nothing_to_settle';
  END IF;

  IF p_expected_amount IS NULL OR p_expected_amount <= 0 THEN
    RAISE EXCEPTION 'invalid_amount';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM profiles WHERE id = p_created_by AND role = 'super_admin'
  ) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  -- Lock every unsettled confirmed payment, so no concurrent settlement can
  -- claim the same rows between the check below and the UPDATE.
  PERFORM 1
  FROM payments
  WHERE payment_status = 'confirmed' AND payout_id IS NULL
  FOR UPDATE;

  SELECT array_agg(id ORDER BY id) INTO v_locked_ids
  FROM payments
  WHERE payment_status = 'confirmed' AND payout_id IS NULL;

  SELECT array_agg(DISTINCT x ORDER BY x) INTO v_requested_ids
  FROM unnest(p_payment_ids) AS x;

  -- The set the admin saw must equal what is outstanding right now.
  IF v_locked_ids IS NULL OR v_locked_ids IS DISTINCT FROM v_requested_ids THEN
    RAISE EXCEPTION 'payments_changed';
  END IF;

  -- Same EO/EE split as the dashboard: only PLAN_EO_* is EO (30%); EE and
  -- legacy Mix plans count as EE (35%).
  SELECT
    COALESCE(SUM(commission), 0),
    COALESCE(SUM(commission) FILTER (WHERE plan LIKE 'PLAN\_EO\_%'), 0),
    COALESCE(SUM(commission) FILTER (WHERE plan NOT LIKE 'PLAN\_EO\_%'), 0),
    COUNT(*),
    MIN(created_at),
    MAX(created_at)
  INTO v_total, v_eo, v_ee, v_count, v_period_start, v_period_end
  FROM payments
  WHERE id = ANY (v_requested_ids);

  -- Checked before the amount comparison so a fractional commission surfaces
  -- as its own error instead of looking like a concurrent change.
  IF v_eo <> trunc(v_eo) OR v_ee <> trunc(v_ee) THEN
    RAISE EXCEPTION 'non_integer_amount';
  END IF;

  IF v_total <> p_expected_amount THEN
    RAISE EXCEPTION 'payments_changed';
  END IF;

  INSERT INTO commission_payouts (
    amount, eo_amount, ee_amount, payment_count,
    payee_email, payment_method, transaction_reference, note,
    period_start, period_end, created_by
  )
  VALUES (
    v_total::INTEGER, v_eo::INTEGER, v_ee::INTEGER, v_count,
    lower(trim(p_payee_email)), p_payment_method, trim(p_transaction_reference),
    NULLIF(trim(COALESCE(p_note, '')), ''),
    v_period_start, v_period_end, p_created_by
  )
  RETURNING * INTO v_payout;

  UPDATE payments
  SET payout_id = v_payout.id
  WHERE id = ANY (v_requested_ids);

  RETURN v_payout;
END;
$$;

-- Server code only (service-role key, after its own super_admin check);
-- never callable from a browser session.
REVOKE ALL ON FUNCTION public.settle_commissions(UUID[], INTEGER, TEXT, TEXT, TEXT, TEXT, UUID)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.settle_commissions(UUID[], INTEGER, TEXT, TEXT, TEXT, TEXT, UUID)
  TO service_role;

-- Payout receipt confirmation: after an admin records a payout ("Payer
-- maintenant"), the person who receives the money confirms it from their own
-- super_admin account: "J'ai bien reçu" or "Pas reçu" (with a comment).
--
-- Who may answer: a super_admin whose sign-in email is the payout's
-- payee_email AND who did not record the payout. So the admin who pays can
-- never confirm their own payment.
--
-- Transitions:  pending -> received | not_received
--               not_received -> received   (the money arrived late)
--               received is final.

-- ─── 1. Columns ──────────────────────────────────────────────────────────────
ALTER TABLE public.commission_payouts
  ADD COLUMN IF NOT EXISTS receipt_status VARCHAR(20) NOT NULL DEFAULT 'pending'
    CHECK (receipt_status IN ('pending', 'received', 'not_received')),
  ADD COLUMN IF NOT EXISTS receipt_comment TEXT
    CHECK (receipt_comment IS NULL OR char_length(receipt_comment) <= 500),
  ADD COLUMN IF NOT EXISTS receipt_updated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS receipt_updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  DROP CONSTRAINT IF EXISTS commission_payouts_not_received_needs_comment,
  ADD CONSTRAINT commission_payouts_not_received_needs_comment
    CHECK (receipt_status <> 'not_received' OR receipt_comment IS NOT NULL);

CREATE INDEX IF NOT EXISTS idx_commission_payouts_receipt_pending
  ON public.commission_payouts (created_at)
  WHERE receipt_status <> 'received';

-- ─── 2. Atomic confirmation ──────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.respond_to_payout(
  p_payout_id UUID,
  p_user_id UUID,
  p_status TEXT,
  p_comment TEXT
)
RETURNS public.commission_payouts
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_payout public.commission_payouts;
  v_email TEXT;
  v_comment TEXT := NULLIF(trim(COALESCE(p_comment, '')), '');
BEGIN
  IF p_status NOT IN ('received', 'not_received') THEN
    RAISE EXCEPTION 'invalid_status';
  END IF;

  IF p_status = 'not_received' AND v_comment IS NULL THEN
    RAISE EXCEPTION 'comment_required';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM profiles WHERE id = p_user_id AND role = 'super_admin'
  ) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  SELECT lower(trim(email)) INTO v_email FROM auth.users WHERE id = p_user_id;

  -- Lock the row so two clicks (or two tabs) can't both answer.
  SELECT * INTO v_payout FROM commission_payouts WHERE id = p_payout_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'payout_not_found';
  END IF;

  IF v_email IS NULL
     OR v_email <> v_payout.payee_email
     OR v_payout.created_by IS NOT DISTINCT FROM p_user_id THEN
    RAISE EXCEPTION 'not_payee';
  END IF;

  IF v_payout.receipt_status = 'received'
     OR (v_payout.receipt_status = 'not_received' AND p_status = 'not_received') THEN
    RAISE EXCEPTION 'already_answered';
  END IF;

  UPDATE commission_payouts
  SET receipt_status = p_status,
      -- Keep the "not received" comment as history when it is later received.
      receipt_comment = COALESCE(v_comment, receipt_comment),
      receipt_updated_at = NOW(),
      receipt_updated_by = p_user_id
  WHERE id = p_payout_id
  RETURNING * INTO v_payout;

  RETURN v_payout;
END;
$$;

REVOKE ALL ON FUNCTION public.respond_to_payout(UUID, UUID, TEXT, TEXT)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.respond_to_payout(UUID, UUID, TEXT, TEXT)
  TO service_role;

COMMIT;

-- Make the Supabase API see the new tables and columns right away.
NOTIFY pgrst, 'reload schema';
