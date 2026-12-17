-- ============================================================================
-- ResumeHelp Referral & Earn System — Phase 2 Database Migration (Financial-Hardened)
-- File: supabase/migrations/001_referral_system.sql
--
-- COMPATIBILITY & FINANCIAL INTEGRITY GUARANTEES:
-- 1. Strictly additive on public.resume_orders; preserves all existing columns,
--    constraints (pkey, plan/addon/status/consent checks), update_updated_at()
--    trigger, and historical rows.
-- 2. All monetary values use integer paise (INR * 100). Never floating-point.
-- 3. Authoritative server/DB pricing snapshot (original_subtotal_paise,
--    referral_discount_paise, final_amount_paise) stored for ALL new orders,
--    enforcing exact 25% referral discount and zero discount stacking.
-- 4. Independent DB validation of plan/add-on commissions (5000 / 10000 / 1500
--    paise) and commission_breakdown inside credit_referral_commission_for_order.
-- 5. Immutable referral attribution & self-referral prevention via DB trigger.
-- 6. Append-only immutability triggers (UPDATE/DELETE/TRUNCATE) on
--    public.wallet_transactions.
-- 7. RLS restricts authenticated users to read-only SELECT on their own rows.
-- 8. Financial mutations execute inside atomic SECURITY DEFINER transactions
--    locked to service_role with uniform deadlock-free lock ordering.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. TABLE: public.referral_profiles
-- One profile and one permanent unique referral code per Google-authenticated user.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.referral_profiles (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE RESTRICT,
  email text NOT NULL,
  referral_code text NOT NULL,
  upi_id text NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT referral_profiles_email_normalized_chk
    CHECK (email = lower(btrim(email)) AND length(email) > 3),
  CONSTRAINT referral_profiles_code_unique
    UNIQUE (referral_code),
  CONSTRAINT referral_profiles_code_format_chk
    CHECK (referral_code ~ '^RH[A-HJ-NP-Z2-9]{6,10}$'),
  CONSTRAINT referral_profiles_upi_format_chk
    CHECK (
      upi_id IS NULL
      OR upi_id ~ '^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9.-]{2,64}$'
    )
);

CREATE INDEX IF NOT EXISTS idx_referral_profiles_email
  ON public.referral_profiles (email);

-- ----------------------------------------------------------------------------
-- 2. EXTEND EXISTING TABLE: public.resume_orders
-- Preserves all historical rows, existing constraints, and existing triggers.
-- ----------------------------------------------------------------------------
ALTER TABLE public.resume_orders
  ADD COLUMN IF NOT EXISTS referral_code text NULL,
  ADD COLUMN IF NOT EXISTS referrer_user_id uuid NULL,
  ADD COLUMN IF NOT EXISTS original_subtotal_paise integer NULL,
  ADD COLUMN IF NOT EXISTS referral_discount_paise integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS final_amount_paise integer NULL,
  ADD COLUMN IF NOT EXISTS referral_attribution_timestamp timestamptz NULL;

-- Drop-and-recreate ONLY newly added referral constraints on public.resume_orders so
-- re-running after an earlier draft cannot preserve weaker constraint definitions,
-- while leaving all existing resume_orders constraints untouched.
ALTER TABLE public.resume_orders
  DROP CONSTRAINT IF EXISTS resume_orders_referrer_user_id_fkey,
  DROP CONSTRAINT IF EXISTS resume_orders_original_subtotal_paise_chk,
  DROP CONSTRAINT IF EXISTS resume_orders_referral_discount_paise_chk,
  DROP CONSTRAINT IF EXISTS resume_orders_final_amount_paise_chk,
  DROP CONSTRAINT IF EXISTS resume_orders_paise_math_chk,
  DROP CONSTRAINT IF EXISTS resume_orders_referral_pair_chk;

ALTER TABLE public.resume_orders
  ADD CONSTRAINT resume_orders_referrer_user_id_fkey
    FOREIGN KEY (referrer_user_id) REFERENCES public.referral_profiles(user_id) ON DELETE RESTRICT,
  ADD CONSTRAINT resume_orders_original_subtotal_paise_chk
    CHECK (original_subtotal_paise IS NULL OR original_subtotal_paise >= 0),
  ADD CONSTRAINT resume_orders_referral_discount_paise_chk
    CHECK (referral_discount_paise >= 0),
  ADD CONSTRAINT resume_orders_final_amount_paise_chk
    CHECK (final_amount_paise IS NULL OR final_amount_paise >= 0),
  ADD CONSTRAINT resume_orders_paise_math_chk
    CHECK (
      (
        original_subtotal_paise IS NULL
        AND final_amount_paise IS NULL
        AND referral_discount_paise = 0
      )
      OR (
        original_subtotal_paise IS NOT NULL
        AND final_amount_paise IS NOT NULL
        AND referral_discount_paise <= original_subtotal_paise
        AND final_amount_paise = original_subtotal_paise - referral_discount_paise
      )
    ),
  ADD CONSTRAINT resume_orders_referral_pair_chk
    CHECK (
      (
        referral_code IS NULL
        AND referrer_user_id IS NULL
        AND referral_discount_paise = 0
        AND referral_attribution_timestamp IS NULL
      )
      OR (
        referral_code IS NOT NULL
        AND referrer_user_id IS NOT NULL
        AND original_subtotal_paise IS NOT NULL
        AND final_amount_paise IS NOT NULL
        AND referral_attribution_timestamp IS NOT NULL
        AND referral_discount_paise = (original_subtotal_paise * 25) / 100
      )
    );

CREATE INDEX IF NOT EXISTS idx_resume_orders_referrer_user_id
  ON public.resume_orders (referrer_user_id)
  WHERE referrer_user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_resume_orders_referral_code
  ON public.resume_orders (referral_code)
  WHERE referral_code IS NOT NULL;

-- ----------------------------------------------------------------------------
-- 3. TABLE: public.referral_commissions
-- One commission record per paid referred order (UNIQUE on order_id).
-- Commission becomes 'available' immediately upon verified payment (no hold).
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.referral_commissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  referrer_user_id uuid NOT NULL
    REFERENCES public.referral_profiles(user_id) ON DELETE RESTRICT,
  order_id uuid NOT NULL
    REFERENCES public.resume_orders(id) ON DELETE RESTRICT,
  commission_amount_paise integer NOT NULL,
  commission_breakdown jsonb NOT NULL,
  status text NOT NULL DEFAULT 'available',
  created_at timestamptz NOT NULL DEFAULT now(),
  reversed_at timestamptz NULL,

  CONSTRAINT referral_commissions_order_unique UNIQUE (order_id),
  CONSTRAINT referral_commissions_amount_chk CHECK (commission_amount_paise > 0),
  CONSTRAINT referral_commissions_breakdown_obj_chk
    CHECK (jsonb_typeof(commission_breakdown) = 'object'),
  CONSTRAINT referral_commissions_status_chk
    CHECK (status IN ('available', 'reversed')),
  CONSTRAINT referral_commissions_reversed_ts_chk CHECK (
    (status = 'available' AND reversed_at IS NULL)
    OR (status = 'reversed' AND reversed_at IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_referral_commissions_referrer_created
  ON public.referral_commissions (referrer_user_id, created_at DESC);

-- ----------------------------------------------------------------------------
-- 4. TABLE: public.referral_payout_requests
-- Manual UPI withdrawal requests (minimum Rs 50 = 5000 paise).
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.referral_payout_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  referrer_user_id uuid NOT NULL
    REFERENCES public.referral_profiles(user_id) ON DELETE RESTRICT,
  amount_paise integer NOT NULL,
  upi_id text NOT NULL,
  status text NOT NULL DEFAULT 'requested',
  transaction_reference text NULL,
  admin_notes text NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz NULL,

  CONSTRAINT referral_payout_requests_min_amount_chk
    CHECK (amount_paise >= 5000),
  CONSTRAINT referral_payout_requests_upi_format_chk
    CHECK (upi_id ~ '^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9.-]{2,64}$'),
  CONSTRAINT referral_payout_requests_status_chk
    CHECK (status IN ('requested', 'paid', 'rejected')),
  CONSTRAINT referral_payout_requests_paid_ref_chk CHECK (
    status <> 'paid'
    OR (
      transaction_reference IS NOT NULL
      AND length(btrim(transaction_reference)) > 0
      AND processed_at IS NOT NULL
    )
  ),
  CONSTRAINT referral_payout_requests_processed_ts_chk CHECK (
    (status = 'requested' AND processed_at IS NULL)
    OR (status IN ('paid', 'rejected') AND processed_at IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_referral_payout_requests_referrer_created
  ON public.referral_payout_requests (referrer_user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_referral_payout_requests_status_created
  ON public.referral_payout_requests (status, created_at ASC);

-- ----------------------------------------------------------------------------
-- 5. TABLE: public.wallet_transactions
-- Immutable append-only financial ledger (all amounts positive paise).
-- Balance equation:
--   available = SUM(COMMISSION_CREDIT) - SUM(COMMISSION_REVERSAL)
--               - SUM(WITHDRAWAL_RESERVE) + SUM(WITHDRAWAL_RELEASE)
--   reserved  = SUM(WITHDRAWAL_RESERVE) - SUM(WITHDRAWAL_RELEASE) - SUM(WITHDRAWAL_PAID)
--   paid_out  = SUM(WITHDRAWAL_PAID)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.wallet_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL
    REFERENCES public.referral_profiles(user_id) ON DELETE RESTRICT,
  transaction_type text NOT NULL,
  amount_paise integer NOT NULL,
  reference_type text NOT NULL,
  reference_id uuid NOT NULL,
  description text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT wallet_transactions_type_chk CHECK (
    transaction_type IN (
      'COMMISSION_CREDIT',
      'COMMISSION_REVERSAL',
      'WITHDRAWAL_RESERVE',
      'WITHDRAWAL_RELEASE',
      'WITHDRAWAL_PAID'
    )
  ),
  CONSTRAINT wallet_transactions_amount_chk CHECK (amount_paise > 0),
  CONSTRAINT wallet_transactions_ref_type_chk CHECK (
    reference_type IN ('referral_commission', 'referral_payout_request')
  ),
  CONSTRAINT wallet_transactions_unique_ref_event
    UNIQUE (reference_type, reference_id, transaction_type)
);

CREATE INDEX IF NOT EXISTS idx_wallet_transactions_user_created
  ON public.wallet_transactions (user_id, created_at DESC);

-- ----------------------------------------------------------------------------
-- 6. ROW LEVEL SECURITY (RLS)
-- Read-only self-scoped SELECT for authenticated users; zero client writes.
-- ----------------------------------------------------------------------------
ALTER TABLE public.referral_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.referral_commissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.referral_payout_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wallet_transactions ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.referral_profiles FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.referral_commissions FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.referral_payout_requests FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.wallet_transactions FROM PUBLIC, anon, authenticated;

GRANT SELECT ON TABLE public.referral_profiles TO authenticated;
GRANT SELECT ON TABLE public.referral_commissions TO authenticated;
GRANT SELECT ON TABLE public.referral_payout_requests TO authenticated;
GRANT SELECT ON TABLE public.wallet_transactions TO authenticated;

GRANT ALL ON TABLE public.referral_profiles TO service_role;
GRANT ALL ON TABLE public.referral_commissions TO service_role;
GRANT ALL ON TABLE public.referral_payout_requests TO service_role;
GRANT ALL ON TABLE public.wallet_transactions TO service_role;

DROP POLICY IF EXISTS referral_profiles_select_own ON public.referral_profiles;
CREATE POLICY referral_profiles_select_own
  ON public.referral_profiles
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS referral_commissions_select_own ON public.referral_commissions;
CREATE POLICY referral_commissions_select_own
  ON public.referral_commissions
  FOR SELECT
  TO authenticated
  USING (auth.uid() = referrer_user_id);

DROP POLICY IF EXISTS referral_payout_requests_select_own ON public.referral_payout_requests;
CREATE POLICY referral_payout_requests_select_own
  ON public.referral_payout_requests
  FOR SELECT
  TO authenticated
  USING (auth.uid() = referrer_user_id);

DROP POLICY IF EXISTS wallet_transactions_select_own ON public.wallet_transactions;
CREATE POLICY wallet_transactions_select_own
  ON public.wallet_transactions
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- ----------------------------------------------------------------------------
-- 7. PRICING & FINANCIAL INTEGRITY HELPERS / TRIGGERS
-- ----------------------------------------------------------------------------

-- 7A. Authoritative integer-paise pricing & commission calculator
-- Listed prices: Standard = 24900, Premium = 69900, each add-on = 9900
-- Commission rates: Standard = 5000, Premium = 10000, each add-on = 1500
CREATE OR REPLACE FUNCTION public._compute_order_pricing_and_commission(
  p_selected_plan text,
  p_addons text[]
)
RETURNS TABLE (
  plan_code text,
  subtotal_paise integer,
  plan_commission_paise integer,
  addons_jsonb jsonb,
  addons_commission_paise integer,
  total_commission_paise integer
)
LANGUAGE plpgsql
IMMUTABLE
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_plan_norm text := lower(btrim(COALESCE(p_selected_plan, '')));
  v_plan_code text;
  v_plan_price integer;
  v_plan_comm integer;
  v_has_linkedin boolean := false;
  v_has_cover boolean := false;
  v_item text;
  v_item_norm text;
  v_addons_price integer := 0;
  v_addons_comm integer := 0;
  v_addons_arr jsonb := '[]'::jsonb;
BEGIN
  IF v_plan_norm IN ('student standard', 'standard') THEN
    v_plan_code := 'standard';
    v_plan_price := 24900;
    v_plan_comm := 5000;
  ELSIF v_plan_norm IN ('student premium', 'premium') THEN
    v_plan_code := 'premium';
    v_plan_price := 69900;
    v_plan_comm := 10000;
  ELSE
    RAISE EXCEPTION 'Unsupported selected_plan: %', p_selected_plan;
  END IF;

  FOREACH v_item IN ARRAY COALESCE(p_addons, ARRAY[]::text[]) LOOP
    v_item_norm := lower(btrim(COALESCE(v_item, '')));
    IF v_item_norm = '' THEN
      RAISE EXCEPTION 'Blank add-on entry is not permitted in order.';
    ELSIF v_item_norm IN ('linkedin headline & summary', 'linkedin') THEN
      IF v_has_linkedin THEN
        RAISE EXCEPTION 'Duplicate add-on in order: %', v_item;
      END IF;
      v_has_linkedin := true;
    ELSIF v_item_norm IN ('cover letter template', 'cover_letter') THEN
      IF v_has_cover THEN
        RAISE EXCEPTION 'Duplicate add-on in order: %', v_item;
      END IF;
      v_has_cover := true;
    ELSE
      RAISE EXCEPTION 'Unsupported add-on in order: %', v_item;
    END IF;
  END LOOP;

  IF v_has_linkedin THEN
    v_addons_price := v_addons_price + 9900;
    v_addons_comm := v_addons_comm + 1500;
    v_addons_arr := v_addons_arr || jsonb_build_array(
      jsonb_build_object('id', 'linkedin', 'commission_paise', 1500)
    );
  END IF;

  IF v_has_cover THEN
    v_addons_price := v_addons_price + 9900;
    v_addons_comm := v_addons_comm + 1500;
    v_addons_arr := v_addons_arr || jsonb_build_array(
      jsonb_build_object('id', 'cover_letter', 'commission_paise', 1500)
    );
  END IF;

  RETURN QUERY SELECT
    v_plan_code,
    (v_plan_price + v_addons_price),
    v_plan_comm,
    v_addons_arr,
    v_addons_comm,
    (v_plan_comm + v_addons_comm);
END;
$$;

-- 7B. Enforce pricing snapshot, 25% discount integrity, self-referral ban, and attribution immutability
CREATE OR REPLACE FUNCTION public._enforce_resume_orders_referral_integrity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_ref_profile public.referral_profiles%ROWTYPE;
  v_calc record;
  v_expected_discount integer;
  v_expected_final integer;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF OLD.referral_code IS DISTINCT FROM NEW.referral_code
      OR OLD.referrer_user_id IS DISTINCT FROM NEW.referrer_user_id
      OR OLD.original_subtotal_paise IS DISTINCT FROM NEW.original_subtotal_paise
      OR OLD.referral_discount_paise IS DISTINCT FROM NEW.referral_discount_paise
      OR OLD.final_amount_paise IS DISTINCT FROM NEW.final_amount_paise
      OR OLD.referral_attribution_timestamp IS DISTINCT FROM NEW.referral_attribution_timestamp
    THEN
      RAISE EXCEPTION 'Referral attribution and pricing fields on resume_orders are immutable after order creation.';
    END IF;
    IF NEW.selected_plan IS DISTINCT FROM OLD.selected_plan
      OR NEW.addons IS DISTINCT FROM OLD.addons
    THEN
      IF OLD.original_subtotal_paise IS NOT NULL THEN
        RAISE EXCEPTION 'selected_plan and addons on resume_orders are immutable once pricing snapshot is recorded.';
      END IF;
      PERFORM * FROM public._compute_order_pricing_and_commission(NEW.selected_plan, NEW.addons);
    END IF;
    RETURN NEW;
  END IF;

  -- TG_OP = 'INSERT': compute authoritative integer paise pricing from plan + add-ons
  SELECT * INTO v_calc
  FROM public._compute_order_pricing_and_commission(NEW.selected_plan, NEW.addons);

  IF NEW.referrer_user_id IS NULL THEN
    -- Non-referral order: discount must be 0, attribution columns null, snapshot persisted
    IF NEW.referral_code IS NOT NULL
      OR NEW.referral_attribution_timestamp IS NOT NULL
      OR COALESCE(NEW.referral_discount_paise, 0) <> 0
    THEN
      RAISE EXCEPTION 'Non-referral order cannot include referral code or referral discount.';
    END IF;

    NEW.referral_discount_paise := 0;

    IF NEW.original_subtotal_paise IS NULL AND NEW.final_amount_paise IS NULL THEN
      -- Backfill authoritative snapshot cleanly when caller omits new snapshot columns
      NEW.original_subtotal_paise := v_calc.subtotal_paise;
      NEW.final_amount_paise := v_calc.subtotal_paise;
    ELSE
      IF NEW.original_subtotal_paise IS DISTINCT FROM v_calc.subtotal_paise
        OR NEW.final_amount_paise IS DISTINCT FROM v_calc.subtotal_paise
      THEN
        RAISE EXCEPTION 'Non-referral order subtotal/final amount does not match listed prices.';
      END IF;
    END IF;

    RETURN NEW;
  END IF;

  -- Referral order: verify active referrer, block self-referral, enforce exact 25% discount
  SELECT * INTO v_ref_profile
  FROM public.referral_profiles
  WHERE user_id = NEW.referrer_user_id;

  IF NOT FOUND OR NOT v_ref_profile.is_active THEN
    RAISE EXCEPTION 'Referenced referral profile is missing or inactive.';
  END IF;

  IF v_ref_profile.referral_code IS DISTINCT FROM NEW.referral_code THEN
    RAISE EXCEPTION 'Referral code does not match referrer_user_id.';
  END IF;

  IF lower(btrim(NEW.email)) = v_ref_profile.email THEN
    RAISE EXCEPTION 'Self-referral is not permitted.';
  END IF;

  v_expected_discount := (v_calc.subtotal_paise * 25) / 100;
  v_expected_final := v_calc.subtotal_paise - v_expected_discount;

  IF NEW.original_subtotal_paise IS DISTINCT FROM v_calc.subtotal_paise THEN
    RAISE EXCEPTION 'Referral order original_subtotal_paise mismatch (expected %, got %).',
      v_calc.subtotal_paise, NEW.original_subtotal_paise;
  END IF;

  IF NEW.referral_discount_paise IS DISTINCT FROM v_expected_discount THEN
    RAISE EXCEPTION 'Referral discount must equal exact 25%% of subtotal (expected %, got %).',
      v_expected_discount, NEW.referral_discount_paise;
  END IF;

  IF NEW.final_amount_paise IS DISTINCT FROM v_expected_final THEN
    RAISE EXCEPTION 'Referral order final_amount_paise mismatch (expected %, got %).',
      v_expected_final, NEW.final_amount_paise;
  END IF;

  IF NEW.referral_attribution_timestamp IS NULL THEN
    NEW.referral_attribution_timestamp := now();
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_resume_orders_referral_guard ON public.resume_orders;
CREATE TRIGGER trg_resume_orders_referral_guard
  BEFORE INSERT OR UPDATE ON public.resume_orders
  FOR EACH ROW
  EXECUTE FUNCTION public._enforce_resume_orders_referral_integrity();

-- 7C. Prevent UPDATE or DELETE on immutable wallet_transactions ledger
CREATE OR REPLACE FUNCTION public._prevent_wallet_transactions_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  RAISE EXCEPTION 'wallet_transactions is append-only; % operations are prohibited.', TG_OP;
END;
$$;

DROP TRIGGER IF EXISTS trg_wallet_transactions_immutable ON public.wallet_transactions;
CREATE TRIGGER trg_wallet_transactions_immutable
  BEFORE UPDATE OR DELETE ON public.wallet_transactions
  FOR EACH ROW
  EXECUTE FUNCTION public._prevent_wallet_transactions_mutation();

-- 7D. Prevent TRUNCATE on immutable wallet_transactions ledger
CREATE OR REPLACE FUNCTION public._prevent_wallet_transactions_truncate()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  RAISE EXCEPTION 'wallet_transactions is append-only; TRUNCATE operations are prohibited.';
END;
$$;

DROP TRIGGER IF EXISTS trg_wallet_transactions_no_truncate ON public.wallet_transactions;
CREATE TRIGGER trg_wallet_transactions_no_truncate
  BEFORE TRUNCATE ON public.wallet_transactions
  FOR EACH STATEMENT
  EXECUTE FUNCTION public._prevent_wallet_transactions_truncate();

-- ----------------------------------------------------------------------------
-- 8. ATOMIC HELPER & TRANSACTIONAL RPC FUNCTIONS (service_role only)
-- Uniform lock order: resume_orders -> referral_profiles -> child tables
-- ----------------------------------------------------------------------------

-- 8A. Generate non-ambiguous random referral code (RH + 6 chars) using pg CSPRNG
CREATE OR REPLACE FUNCTION public._generate_referral_code()
RETURNS text
LANGUAGE plpgsql
VOLATILE
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_bytes bytea;
  v_code text := 'RH';
  v_idx integer;
BEGIN
  v_bytes := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
  FOR i IN 0..5 LOOP
    v_idx := (get_byte(v_bytes, i) % length(v_alphabet)) + 1;
    v_code := v_code || substr(v_alphabet, v_idx, 1);
  END LOOP;
  RETURN v_code;
END;
$$;

-- 8B. Idempotent referral profile getter/creator with collision retry
CREATE OR REPLACE FUNCTION public.create_or_get_referral_profile(
  p_user_id uuid,
  p_email text
)
RETURNS public.referral_profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_email text := lower(btrim(p_email));
  v_profile public.referral_profiles;
  v_candidate_code text;
  v_attempt integer := 0;
BEGIN
  IF p_user_id IS NULL OR v_email IS NULL OR length(v_email) < 4 THEN
    RAISE EXCEPTION 'Valid user_id and email are required.';
  END IF;

  SELECT * INTO v_profile
  FROM public.referral_profiles
  WHERE user_id = p_user_id;

  IF FOUND THEN
    IF v_profile.email <> v_email THEN
      UPDATE public.referral_profiles
      SET email = v_email
      WHERE user_id = p_user_id
      RETURNING * INTO v_profile;
    END IF;
    RETURN v_profile;
  END IF;

  LOOP
    v_attempt := v_attempt + 1;
    IF v_attempt > 12 THEN
      RAISE EXCEPTION 'Could not allocate unique referral code after 12 attempts.';
    END IF;

    v_candidate_code := public._generate_referral_code();

    BEGIN
      INSERT INTO public.referral_profiles (user_id, email, referral_code)
      VALUES (p_user_id, v_email, v_candidate_code)
      RETURNING * INTO v_profile;

      RETURN v_profile;
    EXCEPTION
      WHEN unique_violation THEN
        SELECT * INTO v_profile
        FROM public.referral_profiles
        WHERE user_id = p_user_id;

        IF FOUND THEN
          RETURN v_profile;
        END IF;
    END;
  END LOOP;
END;
$$;

-- 8C. Compute consistent wallet balance metrics in paise
CREATE OR REPLACE FUNCTION public.get_referral_wallet_summary(p_user_id uuid)
RETURNS TABLE (
  total_earned_paise bigint,
  reversed_paise bigint,
  available_balance_paise bigint,
  reserved_balance_paise bigint,
  paid_out_paise bigint
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  WITH totals AS (
    SELECT
      COALESCE(SUM(amount_paise) FILTER (WHERE transaction_type = 'COMMISSION_CREDIT'), 0)::bigint AS credits,
      COALESCE(SUM(amount_paise) FILTER (WHERE transaction_type = 'COMMISSION_REVERSAL'), 0)::bigint AS reversals,
      COALESCE(SUM(amount_paise) FILTER (WHERE transaction_type = 'WITHDRAWAL_RESERVE'), 0)::bigint AS reserved,
      COALESCE(SUM(amount_paise) FILTER (WHERE transaction_type = 'WITHDRAWAL_RELEASE'), 0)::bigint AS released,
      COALESCE(SUM(amount_paise) FILTER (WHERE transaction_type = 'WITHDRAWAL_PAID'), 0)::bigint AS paid
    FROM public.wallet_transactions
    WHERE user_id = p_user_id
  )
  SELECT
    (credits - reversals) AS total_earned_paise,
    reversals AS reversed_paise,
    (credits - reversals - reserved + released) AS available_balance_paise,
    (reserved - released - paid) AS reserved_balance_paise,
    paid AS paid_out_paise
  FROM totals;
$$;

-- 8D. Atomically credit instant commission after server-verified payment & DB math validation
CREATE OR REPLACE FUNCTION public.credit_referral_commission_for_order(
  p_order_id uuid,
  p_commission_amount_paise integer,
  p_commission_breakdown jsonb
)
RETURNS TABLE (
  credited boolean,
  commission_id uuid,
  reason text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_order public.resume_orders%ROWTYPE;
  v_profile public.referral_profiles%ROWTYPE;
  v_calc record;
  v_expected_discount integer;
  v_commission_id uuid;
  v_b_addons jsonb;
BEGIN
  SELECT * INTO v_order
  FROM public.resume_orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN QUERY SELECT false, NULL::uuid, 'Order not found.';
    RETURN;
  END IF;

  IF v_order.referrer_user_id IS NULL THEN
    RETURN QUERY SELECT false, NULL::uuid, 'Order has no referrer.';
    RETURN;
  END IF;

  IF v_order.payment_status <> 'paid' THEN
    RETURN QUERY SELECT false, NULL::uuid, 'Order payment is not verified as paid.';
    RETURN;
  END IF;

  -- Independently verify pricing snapshot & compute authoritative commission from plan + add-ons
  SELECT * INTO v_calc
  FROM public._compute_order_pricing_and_commission(v_order.selected_plan, v_order.addons);

  v_expected_discount := (v_calc.subtotal_paise * 25) / 100;

  IF v_order.original_subtotal_paise IS DISTINCT FROM v_calc.subtotal_paise
    OR v_order.referral_discount_paise IS DISTINCT FROM v_expected_discount
    OR v_order.final_amount_paise IS DISTINCT FROM (v_calc.subtotal_paise - v_expected_discount)
  THEN
    RETURN QUERY SELECT false, NULL::uuid, 'Order pricing snapshot does not match eligible referral terms.';
    RETURN;
  END IF;

  IF p_commission_amount_paise IS NULL
    OR p_commission_amount_paise <> v_calc.total_commission_paise
  THEN
    RETURN QUERY SELECT false, NULL::uuid, 'Commission amount mismatch against order plan and add-ons.';
    RETURN;
  END IF;

  IF p_commission_breakdown IS NULL
    OR jsonb_typeof(p_commission_breakdown) <> 'object'
    OR (p_commission_breakdown->>'plan') IS DISTINCT FROM v_calc.plan_code
    OR COALESCE(p_commission_breakdown->>'plan_commission_paise', '') !~ '^\d+$'
    OR (p_commission_breakdown->>'plan_commission_paise')::integer <> v_calc.plan_commission_paise
    OR COALESCE(p_commission_breakdown->>'addons_commission_paise', '') !~ '^\d+$'
    OR (p_commission_breakdown->>'addons_commission_paise')::integer <> v_calc.addons_commission_paise
    OR COALESCE(p_commission_breakdown->>'total_commission_paise', '') !~ '^\d+$'
    OR (p_commission_breakdown->>'total_commission_paise')::integer <> v_calc.total_commission_paise
    OR jsonb_typeof(p_commission_breakdown->'addons') <> 'array'
  THEN
    RETURN QUERY SELECT false, NULL::uuid, 'Invalid commission breakdown structure or line-item mismatch.';
    RETURN;
  END IF;

  v_b_addons := p_commission_breakdown->'addons';
  IF jsonb_array_length(v_b_addons) <> jsonb_array_length(v_calc.addons_jsonb)
    OR NOT (v_b_addons @> v_calc.addons_jsonb AND v_calc.addons_jsonb @> v_b_addons)
  THEN
    RETURN QUERY SELECT false, NULL::uuid, 'Commission breakdown add-ons do not match order add-ons.';
    RETURN;
  END IF;

  SELECT * INTO v_profile
  FROM public.referral_profiles
  WHERE user_id = v_order.referrer_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN QUERY SELECT false, NULL::uuid, 'Referrer profile not found.';
    RETURN;
  END IF;

  IF lower(btrim(v_order.email)) = v_profile.email THEN
    RETURN QUERY SELECT false, NULL::uuid, 'Self-referral blocked.';
    RETURN;
  END IF;

  INSERT INTO public.referral_commissions (
    referrer_user_id,
    order_id,
    commission_amount_paise,
    commission_breakdown,
    status
  )
  VALUES (
    v_order.referrer_user_id,
    v_order.id,
    v_calc.total_commission_paise,
    p_commission_breakdown,
    'available'
  )
  ON CONFLICT (order_id) DO NOTHING
  RETURNING id INTO v_commission_id;

  IF v_commission_id IS NULL THEN
    SELECT id INTO v_commission_id
    FROM public.referral_commissions
    WHERE order_id = v_order.id;

    RETURN QUERY SELECT false, v_commission_id, 'Commission already credited.';
    RETURN;
  END IF;

  INSERT INTO public.wallet_transactions (
    user_id,
    transaction_type,
    amount_paise,
    reference_type,
    reference_id,
    description
  )
  VALUES (
    v_order.referrer_user_id,
    'COMMISSION_CREDIT',
    v_calc.total_commission_paise,
    'referral_commission',
    v_commission_id,
    'Instant referral commission for paid order #' || upper(substr(v_order.id::text, 1, 8))
  );

  RETURN QUERY SELECT true, v_commission_id, 'Commission credited.';
END;
$$;

-- Atomic DB safety-net trigger: credit commission in the same transaction when
-- resume_orders.payment_status becomes 'paid' for a referred order.
CREATE OR REPLACE FUNCTION public._auto_credit_commission_on_paid()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_calc record;
  v_breakdown jsonb;
BEGIN
  IF NEW.payment_status = 'paid'
    AND NEW.referrer_user_id IS NOT NULL
    AND (TG_OP = 'INSERT' OR OLD.payment_status IS DISTINCT FROM 'paid')
  THEN
    SELECT * INTO v_calc
    FROM public._compute_order_pricing_and_commission(NEW.selected_plan, NEW.addons);

    v_breakdown := jsonb_build_object(
      'plan', v_calc.plan_code,
      'plan_commission_paise', v_calc.plan_commission_paise,
      'addons', v_calc.addons_jsonb,
      'addons_commission_paise', v_calc.addons_commission_paise,
      'total_commission_paise', v_calc.total_commission_paise
    );

    PERFORM * FROM public.credit_referral_commission_for_order(
      NEW.id,
      v_calc.total_commission_paise,
      v_breakdown
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_resume_orders_auto_credit_commission ON public.resume_orders;
CREATE TRIGGER trg_resume_orders_auto_credit_commission
  AFTER INSERT OR UPDATE OF payment_status ON public.resume_orders
  FOR EACH ROW
  WHEN (NEW.payment_status = 'paid' AND NEW.referrer_user_id IS NOT NULL)
  EXECUTE FUNCTION public._auto_credit_commission_on_paid();

-- Idempotent batch recovery RPC for paid referred orders missing a commission record
CREATE OR REPLACE FUNCTION public.reconcile_missing_referral_commissions(
  p_limit integer DEFAULT 100
)
RETURNS TABLE (
  order_id uuid,
  credited boolean,
  commission_id uuid,
  reason text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_lim integer := LEAST(GREATEST(COALESCE(p_limit, 100), 1), 500);
  v_order record;
  v_calc record;
  v_breakdown jsonb;
  v_res record;
BEGIN
  FOR v_order IN
    SELECT o.id, o.selected_plan, o.addons
    FROM public.resume_orders o
    WHERE o.payment_status = 'paid'
      AND o.referrer_user_id IS NOT NULL
      AND NOT EXISTS (
        SELECT 1 FROM public.referral_commissions rc
        WHERE rc.order_id = o.id
      )
    ORDER BY o.paid_at ASC NULLS LAST, o.created_at ASC
    LIMIT v_lim
  LOOP
    SELECT * INTO v_calc
    FROM public._compute_order_pricing_and_commission(v_order.selected_plan, v_order.addons);

    v_breakdown := jsonb_build_object(
      'plan', v_calc.plan_code,
      'plan_commission_paise', v_calc.plan_commission_paise,
      'addons', v_calc.addons_jsonb,
      'addons_commission_paise', v_calc.addons_commission_paise,
      'total_commission_paise', v_calc.total_commission_paise
    );

    SELECT * INTO v_res
    FROM public.credit_referral_commission_for_order(
      v_order.id,
      v_calc.total_commission_paise,
      v_breakdown
    );

    order_id := v_order.id;
    credited := v_res.credited;
    commission_id := v_res.commission_id;
    reason := v_res.reason;
    RETURN NEXT;
  END LOOP;
END;
$$;

-- 8E. Atomically reverse commission if a paid order is refunded
CREATE OR REPLACE FUNCTION public.reverse_referral_commission_for_order(
  p_order_id uuid,
  p_reason text DEFAULT 'Order payment refunded'
)
RETURNS TABLE (
  reversed boolean,
  commission_id uuid,
  reason text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_referrer_id uuid;
  v_comm public.referral_commissions%ROWTYPE;
BEGIN
  -- Acquire lock on resume_orders first to preserve global lock ordering
  PERFORM 1
  FROM public.resume_orders
  WHERE id = p_order_id
  FOR UPDATE;

  SELECT referrer_user_id INTO v_referrer_id
  FROM public.referral_commissions
  WHERE order_id = p_order_id;

  IF NOT FOUND THEN
    RETURN QUERY SELECT false, NULL::uuid, 'No commission exists for this order.';
    RETURN;
  END IF;

  PERFORM 1
  FROM public.referral_profiles
  WHERE user_id = v_referrer_id
  FOR UPDATE;

  SELECT * INTO v_comm
  FROM public.referral_commissions
  WHERE order_id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN QUERY SELECT false, NULL::uuid, 'No commission exists for this order.';
    RETURN;
  END IF;

  IF v_comm.status = 'reversed' THEN
    RETURN QUERY SELECT false, v_comm.id, 'Commission already reversed.';
    RETURN;
  END IF;

  UPDATE public.referral_commissions
  SET status = 'reversed',
      reversed_at = now()
  WHERE id = v_comm.id;

  INSERT INTO public.wallet_transactions (
    user_id,
    transaction_type,
    amount_paise,
    reference_type,
    reference_id,
    description
  )
  VALUES (
    v_comm.referrer_user_id,
    'COMMISSION_REVERSAL',
    v_comm.commission_amount_paise,
    'referral_commission',
    v_comm.id,
    COALESCE(NULLIF(btrim(p_reason), ''), 'Order payment refunded')
      || ' (Order #' || upper(substr(p_order_id::text, 1, 8)) || ')'
  );

  RETURN QUERY SELECT true, v_comm.id, 'Commission reversed.';
END;
$$;

-- Safety-net trigger: automatically reverse commission if resume_orders.payment_status transitions paid -> refunded
CREATE OR REPLACE FUNCTION public._auto_reverse_commission_on_refund()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF OLD.payment_status = 'paid' AND NEW.payment_status = 'refunded' THEN
    PERFORM * FROM public.reverse_referral_commission_for_order(
      NEW.id,
      'Automatic reversal on order refund'
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_resume_orders_auto_reverse_commission ON public.resume_orders;
CREATE TRIGGER trg_resume_orders_auto_reverse_commission
  AFTER UPDATE OF payment_status ON public.resume_orders
  FOR EACH ROW
  WHEN (OLD.payment_status = 'paid' AND NEW.payment_status = 'refunded')
  EXECUTE FUNCTION public._auto_reverse_commission_on_refund();

-- 8F. Atomically reserve wallet balance and create a withdrawal request (min Rs 50)
CREATE OR REPLACE FUNCTION public.request_referral_withdrawal(
  p_user_id uuid,
  p_amount_paise integer,
  p_upi_id text
)
RETURNS TABLE (
  request_id uuid,
  available_after_paise bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_profile public.referral_profiles%ROWTYPE;
  v_available bigint;
  v_request_id uuid;
  v_clean_upi text := btrim(p_upi_id);
BEGIN
  IF p_amount_paise IS NULL OR p_amount_paise < 5000 THEN
    RAISE EXCEPTION 'Minimum withdrawal amount is Rs 50 (5000 paise).';
  END IF;

  SELECT * INTO v_profile
  FROM public.referral_profiles
  WHERE user_id = p_user_id
  FOR UPDATE;

  IF NOT FOUND OR NOT v_profile.is_active THEN
    RAISE EXCEPTION 'Active referral profile not found.';
  END IF;

  IF v_clean_upi IS NULL OR v_clean_upi !~ '^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9.-]{2,64}$' THEN
    RAISE EXCEPTION 'Valid UPI ID is required for withdrawal.';
  END IF;

  SELECT available_balance_paise INTO v_available
  FROM public.get_referral_wallet_summary(p_user_id);

  IF COALESCE(v_available, 0) < p_amount_paise THEN
    RAISE EXCEPTION 'Insufficient available wallet balance.';
  END IF;

  INSERT INTO public.referral_payout_requests (
    referrer_user_id,
    amount_paise,
    upi_id,
    status
  )
  VALUES (
    p_user_id,
    p_amount_paise,
    v_clean_upi,
    'requested'
  )
  RETURNING id INTO v_request_id;

  INSERT INTO public.wallet_transactions (
    user_id,
    transaction_type,
    amount_paise,
    reference_type,
    reference_id,
    description
  )
  VALUES (
    p_user_id,
    'WITHDRAWAL_RESERVE',
    p_amount_paise,
    'referral_payout_request',
    v_request_id,
    'Reserved for UPI withdrawal to ' || v_clean_upi
  );

  RETURN QUERY SELECT v_request_id, (v_available - p_amount_paise)::bigint;
END;
$$;

-- 8G. Admin payout processor: finalize UPI payout ('paid') or release ('rejected')
CREATE OR REPLACE FUNCTION public.process_referral_payout_request(
  p_request_id uuid,
  p_action text,
  p_transaction_reference text DEFAULT NULL,
  p_admin_notes text DEFAULT NULL
)
RETURNS public.referral_payout_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_referrer_id uuid;
  v_req public.referral_payout_requests%ROWTYPE;
  v_available_after_reserve bigint;
  v_ref text := NULLIF(btrim(COALESCE(p_transaction_reference, '')), '');
  v_notes text := NULLIF(btrim(COALESCE(p_admin_notes, '')), '');
BEGIN
  IF p_action IS NULL OR p_action NOT IN ('paid', 'rejected') THEN
    RAISE EXCEPTION 'Invalid payout action.';
  END IF;

  SELECT referrer_user_id INTO v_referrer_id
  FROM public.referral_payout_requests
  WHERE id = p_request_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payout request not found.';
  END IF;

  PERFORM 1
  FROM public.referral_profiles
  WHERE user_id = v_referrer_id
  FOR UPDATE;

  SELECT * INTO v_req
  FROM public.referral_payout_requests
  WHERE id = p_request_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payout request not found.';
  END IF;

  IF v_req.status <> 'requested' THEN
    RAISE EXCEPTION 'Payout request has already been processed (status: %).', v_req.status;
  END IF;

  IF p_action = 'paid' THEN
    IF v_ref IS NULL THEN
      RAISE EXCEPTION 'UPI transaction reference / UTR is required when marking a payout paid.';
    END IF;

    SELECT available_balance_paise INTO v_available_after_reserve
    FROM public.get_referral_wallet_summary(v_req.referrer_user_id);

    IF COALESCE(v_available_after_reserve, 0) < 0 THEN
      RAISE EXCEPTION 'Insufficient net settled balance (commission reversal occurred while payout was pending). Reject this request to release reserved funds.';
    END IF;

    UPDATE public.referral_payout_requests
    SET status = 'paid',
        transaction_reference = v_ref,
        admin_notes = COALESCE(v_notes, admin_notes),
        processed_at = now()
    WHERE id = v_req.id
    RETURNING * INTO v_req;

    INSERT INTO public.wallet_transactions (
      user_id,
      transaction_type,
      amount_paise,
      reference_type,
      reference_id,
      description
    )
    VALUES (
      v_req.referrer_user_id,
      'WITHDRAWAL_PAID',
      v_req.amount_paise,
      'referral_payout_request',
      v_req.id,
      'UPI payout completed (Ref: ' || v_ref || ')'
    );
  ELSE
    UPDATE public.referral_payout_requests
    SET status = 'rejected',
        transaction_reference = v_ref,
        admin_notes = COALESCE(v_notes, admin_notes),
        processed_at = now()
    WHERE id = v_req.id
    RETURNING * INTO v_req;

    INSERT INTO public.wallet_transactions (
      user_id,
      transaction_type,
      amount_paise,
      reference_type,
      reference_id,
      description
    )
    VALUES (
      v_req.referrer_user_id,
      'WITHDRAWAL_RELEASE',
      v_req.amount_paise,
      'referral_payout_request',
      v_req.id,
      'Withdrawal rejected — reserved balance released back to wallet'
    );
  END IF;

  RETURN v_req;
END;
$$;

-- Restrict all referral trigger & RPC functions strictly away from PUBLIC/anon/authenticated
REVOKE ALL ON FUNCTION public._compute_order_pricing_and_commission(text, text[]) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._enforce_resume_orders_referral_integrity() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._prevent_wallet_transactions_mutation() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._prevent_wallet_transactions_truncate() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._auto_reverse_commission_on_refund() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._auto_credit_commission_on_paid() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._generate_referral_code() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.create_or_get_referral_profile(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_referral_wallet_summary(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.credit_referral_commission_for_order(uuid, integer, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.reconcile_missing_referral_commissions(integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.reverse_referral_commission_for_order(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.request_referral_withdrawal(uuid, integer, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.process_referral_payout_request(uuid, text, text, text) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.create_or_get_referral_profile(uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_referral_wallet_summary(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.credit_referral_commission_for_order(uuid, integer, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.reconcile_missing_referral_commissions(integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.reverse_referral_commission_for_order(uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.request_referral_withdrawal(uuid, integer, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.process_referral_payout_request(uuid, text, text, text) TO service_role;

COMMIT;
