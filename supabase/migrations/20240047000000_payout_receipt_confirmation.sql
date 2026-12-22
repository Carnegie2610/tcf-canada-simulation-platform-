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
  ADD COLUMN receipt_status VARCHAR(20) NOT NULL DEFAULT 'pending'
    CHECK (receipt_status IN ('pending', 'received', 'not_received')),
  ADD COLUMN receipt_comment TEXT
    CHECK (receipt_comment IS NULL OR char_length(receipt_comment) <= 500),
  ADD COLUMN receipt_updated_at TIMESTAMPTZ,
  ADD COLUMN receipt_updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD CONSTRAINT commission_payouts_not_received_needs_comment
    CHECK (receipt_status <> 'not_received' OR receipt_comment IS NOT NULL);

CREATE INDEX idx_commission_payouts_receipt_pending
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
