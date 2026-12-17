# Phase 2 Migration Review & Rollback Guide (`001_referral_system.sql`)

This guide documents verified compatibility on `public.resume_orders`, post-migration verification queries, and rollback SQL.

---

## 1. Verified Compatibility Facts (`public.resume_orders` & `public.free_resume_checks`)

Confirmed prior to applying `001_referral_system.sql`:
- `public.resume_orders` has UUID primary key `id`, `selected_plan`, `addons text[]`, `payment_status` (`pending`, `paid`, `failed`, `refunded`), `order_status` (`new`, `in_progress`, `completed`, `cancelled`), and `updated_at`.
- Existing constraints preserved untouched: `resume_orders_pkey`, `resume_orders_addons_check`, `resume_orders_information_consent_check`, `resume_orders_order_status_check`, `resume_orders_payment_status_check`, `resume_orders_privacy_consent_check`, `resume_orders_selected_plan_check`.
- Existing trigger preserved untouched: `update_resume_orders_timestamp` (`BEFORE UPDATE` -> `update_updated_at()`).
- RLS is enabled on both `resume_orders` and `free_resume_checks` with zero client policies (server `service_role` access only).

*(Optional read-only check before running `001_referral_system.sql`:)*

```sql
SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'resume_orders'
ORDER BY ordinal_position;
```

---

## 2. Post-Migration Verification Queries (Run After Executing `001_referral_system.sql`)

```sql
-- Verify new tables have RLS enabled
SELECT tablename, rowsecurity
FROM pg_tables
WHERE schemaname = 'public'
  AND tablename IN (
    'referral_profiles',
    'referral_commissions',
    'referral_payout_requests',
    'wallet_transactions'
  );

-- Verify anon/authenticated cannot write directly to financial tables
SELECT table_name, grantee, privilege_type
FROM information_schema.table_privileges
WHERE table_schema = 'public'
  AND table_name IN (
    'referral_profiles',
    'referral_commissions',
    'referral_payout_requests',
    'wallet_transactions'
  )
ORDER BY table_name, grantee, privilege_type;

-- Verify existing resume_orders triggers and new ledger triggers
SELECT trigger_name, event_manipulation, action_timing
FROM information_schema.triggers
WHERE event_object_schema = 'public'
  AND event_object_table IN ('resume_orders', 'wallet_transactions')
ORDER BY event_object_table, trigger_name;
```

---

## 3. Rollback Instructions & SQL

### Case A — Immediate Rollback (No live referral orders or payouts created yet)
Run inside **Supabase Dashboard -> SQL Editor** to cleanly remove all referral additions while preserving every historical `public.resume_orders` row, constraint, and `update_resume_orders_timestamp` trigger:

```sql
BEGIN;

-- 1. Drop referral triggers on resume_orders and wallet_transactions
DROP TRIGGER IF EXISTS trg_resume_orders_auto_reverse_commission ON public.resume_orders;
DROP TRIGGER IF EXISTS trg_resume_orders_auto_credit_commission ON public.resume_orders;
DROP TRIGGER IF EXISTS trg_resume_orders_referral_guard ON public.resume_orders;
DROP TRIGGER IF EXISTS trg_wallet_transactions_no_truncate ON public.wallet_transactions;
DROP TRIGGER IF EXISTS trg_wallet_transactions_immutable ON public.wallet_transactions;

-- 2. Drop trigger & RPC functions
DROP FUNCTION IF EXISTS public.process_referral_payout_request(uuid, text, text, text);
DROP FUNCTION IF EXISTS public.request_referral_withdrawal(uuid, integer, text);
DROP FUNCTION IF EXISTS public.reverse_referral_commission_for_order(uuid, text);
DROP FUNCTION IF EXISTS public.reconcile_missing_referral_commissions(integer);
DROP FUNCTION IF EXISTS public.credit_referral_commission_for_order(uuid, integer, jsonb);
DROP FUNCTION IF EXISTS public.get_referral_wallet_summary(uuid);
DROP FUNCTION IF EXISTS public.create_or_get_referral_profile(uuid, text);
DROP FUNCTION IF EXISTS public._generate_referral_code();
DROP FUNCTION IF EXISTS public._auto_reverse_commission_on_refund();
DROP FUNCTION IF EXISTS public._auto_credit_commission_on_paid();
DROP FUNCTION IF EXISTS public._prevent_wallet_transactions_truncate();
DROP FUNCTION IF EXISTS public._prevent_wallet_transactions_mutation();
DROP FUNCTION IF EXISTS public._enforce_resume_orders_referral_integrity();
DROP FUNCTION IF EXISTS public._compute_order_pricing_and_commission(text, text[]);

-- 3. Drop new referral & ledger tables in dependency order
DROP TABLE IF EXISTS public.wallet_transactions;
DROP TABLE IF EXISTS public.referral_payout_requests;
DROP TABLE IF EXISTS public.referral_commissions;

-- 4. Drop added indexes, constraints, and columns on public.resume_orders
DROP INDEX IF EXISTS public.idx_resume_orders_referral_code;
DROP INDEX IF EXISTS public.idx_resume_orders_referrer_user_id;

ALTER TABLE public.resume_orders
  DROP CONSTRAINT IF EXISTS resume_orders_referral_pair_chk,
  DROP CONSTRAINT IF EXISTS resume_orders_paise_math_chk,
  DROP CONSTRAINT IF EXISTS resume_orders_final_amount_paise_chk,
  DROP CONSTRAINT IF EXISTS resume_orders_referral_discount_paise_chk,
  DROP CONSTRAINT IF EXISTS resume_orders_original_subtotal_paise_chk,
  DROP CONSTRAINT IF EXISTS resume_orders_referrer_user_id_fkey,
  DROP COLUMN IF EXISTS referral_attribution_timestamp,
  DROP COLUMN IF EXISTS final_amount_paise,
  DROP COLUMN IF EXISTS referral_discount_paise,
  DROP COLUMN IF EXISTS original_subtotal_paise,
  DROP COLUMN IF EXISTS referrer_user_id,
  DROP COLUMN IF EXISTS referral_code;

DROP TABLE IF EXISTS public.referral_profiles;

COMMIT;
```

### Case B — Rollback After Production Usage Starts
If users have already placed referred orders or earned commissions:
- **Do NOT drop tables directly** (`ON DELETE RESTRICT` protects financial audit trails).
- Export `referral_profiles`, `referral_commissions`, `referral_payout_requests`, and `wallet_transactions` for accounting, pause new referrals (`UPDATE public.referral_profiles SET is_active = false;`), settle any open `requested` withdrawals, and archive before dropping objects.
