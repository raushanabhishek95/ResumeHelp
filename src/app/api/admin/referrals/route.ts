import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { getAddonLabels, getPlanLabel } from "@/lib/pricing";
import { isMissingReferralSchemaError } from "@/lib/referral-server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export async function GET() {
  const session = await getAdminSession();
  if (!session.authorized) {
    const status = session.reason === "forbidden" ? 403 : 401;
    return NextResponse.json({ error: "Unauthorized" }, { status });
  }

  try {
    const supabaseAdmin = getSupabaseAdmin();

    const [profilesRes, commissionsRes, payoutsRes, txRes] = await Promise.all([
      supabaseAdmin
        .from("referral_profiles")
        .select("user_id, email, referral_code, upi_id, is_active, created_at")
        .order("created_at", { ascending: false }),
      supabaseAdmin
        .from("referral_commissions")
        .select(
          "id, referrer_user_id, order_id, commission_amount_paise, commission_breakdown, status, created_at, reversed_at"
        )
        .order("created_at", { ascending: false }),
      supabaseAdmin
        .from("referral_payout_requests")
        .select(
          "id, referrer_user_id, amount_paise, upi_id, status, transaction_reference, admin_notes, created_at, processed_at"
        )
        .order("created_at", { ascending: false }),
      supabaseAdmin
        .from("wallet_transactions")
        .select(
          "id, user_id, transaction_type, amount_paise, reference_type, reference_id, description, created_at"
        )
        .order("created_at", { ascending: false })
        .limit(200),
    ]);

    const firstError =
      profilesRes.error ||
      commissionsRes.error ||
      payoutsRes.error ||
      txRes.error;

    if (isMissingReferralSchemaError(firstError)) {
      return NextResponse.json(
        {
          migrationPending: true,
          profiles: [],
          commissions: [],
          payoutRequests: [],
          transactions: [],
          missingCommissionOrdersCount: 0,
        },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    if (firstError) {
      console.error("Admin referrals load error:", firstError);
      return NextResponse.json(
        { error: "Failed to load referral records." },
        { status: 500 }
      );
    }

    const profiles = profilesRes.data ?? [];
    const commissions = commissionsRes.data ?? [];
    const payoutRequests = payoutsRes.data ?? [];
    const transactions = txRes.data ?? [];

    const profileMap = new Map<
      string,
      { email: string; referral_code: string; upi_id: string | null }
    >();
    for (const p of profiles) {
      profileMap.set(p.user_id, {
        email: p.email,
        referral_code: p.referral_code,
        upi_id: p.upi_id ?? null,
      });
    }

    // Aggregate per-user balances accurately via RPC/ledger equation on server
    const balanceMap = new Map<
      string,
      {
        credits: number;
        reversals: number;
        reserved: number;
        released: number;
        paid: number;
      }
    >();
    // Also fetch complete transaction amounts per user in case total rows > 200
    const { data: allTxAmounts } = await supabaseAdmin
      .from("wallet_transactions")
      .select("user_id, transaction_type, amount_paise");

    for (const row of allTxAmounts ?? []) {
      const cur = balanceMap.get(row.user_id) ?? {
        credits: 0,
        reversals: 0,
        reserved: 0,
        released: 0,
        paid: 0,
      };
      const amt = Number(row.amount_paise ?? 0);
      if (row.transaction_type === "COMMISSION_CREDIT") cur.credits += amt;
      else if (row.transaction_type === "COMMISSION_REVERSAL") cur.reversals += amt;
      else if (row.transaction_type === "WITHDRAWAL_RESERVE") cur.reserved += amt;
      else if (row.transaction_type === "WITHDRAWAL_RELEASE") cur.released += amt;
      else if (row.transaction_type === "WITHDRAWAL_PAID") cur.paid += amt;
      balanceMap.set(row.user_id, cur);
    }

    const referralCounts = new Map<
      string,
      { successful: number; reversed: number }
    >();
    for (const c of commissions) {
      const cur = referralCounts.get(c.referrer_user_id) ?? {
        successful: 0,
        reversed: 0,
      };
      if (c.status === "available") cur.successful += 1;
      else if (c.status === "reversed") cur.reversed += 1;
      referralCounts.set(c.referrer_user_id, cur);
    }

    // Enrich commissions with order snippets
    const orderIds = Array.from(new Set(commissions.map((c) => c.order_id)));
    const orderMap = new Map<
      string,
      {
        full_name: string;
        email: string;
        selected_plan: string;
        addons: unknown;
        final_amount_paise: number | null;
        payment_status: string;
      }
    >();
    if (orderIds.length > 0) {
      const { data: orderRows } = await supabaseAdmin
        .from("resume_orders")
        .select(
          "id, full_name, email, selected_plan, addons, final_amount_paise, payment_status"
        )
        .in("id", orderIds);

      for (const o of orderRows ?? []) {
        orderMap.set(o.id, o);
      }
    }

    // Count any paid referred orders currently missing a commission row
    const { data: paidReferredOrders } = await supabaseAdmin
      .from("resume_orders")
      .select("id")
      .eq("payment_status", "paid")
      .not("referrer_user_id", "is", null);

    const commissionedOrderIds = new Set(commissions.map((c) => c.order_id));
    const missingCommissionOrdersCount = (paidReferredOrders ?? []).filter(
      (o) => !commissionedOrderIds.has(o.id)
    ).length;

    const enrichedProfiles = profiles.map((p) => {
      const bal = balanceMap.get(p.user_id) ?? {
        credits: 0,
        reversals: 0,
        reserved: 0,
        released: 0,
        paid: 0,
      };
      const counts = referralCounts.get(p.user_id) ?? {
        successful: 0,
        reversed: 0,
      };
      return {
        ...p,
        successful_referrals: counts.successful,
        reversed_referrals: counts.reversed,
        total_earned_paise: bal.credits - bal.reversals,
        reversed_paise: bal.reversals,
        available_balance_paise:
          bal.credits - bal.reversals - bal.reserved + bal.released,
        reserved_balance_paise: bal.reserved - bal.released - bal.paid,
        paid_out_paise: bal.paid,
      };
    });

    const enrichedCommissions = commissions.map((c) => {
      const refProfile = profileMap.get(c.referrer_user_id);
      const ord = orderMap.get(c.order_id);
      return {
        ...c,
        referrer_email: refProfile?.email ?? "Unknown",
        referrer_code: refProfile?.referral_code ?? "—",
        customer_name: ord?.full_name ?? "Customer",
        customer_email: ord?.email ?? "",
        plan_label: ord ? getPlanLabel(ord.selected_plan) : "Resume Plan",
        addon_labels: ord ? getAddonLabels(ord.addons) : [],
        order_payment_status: ord?.payment_status ?? "paid",
      };
    });

    const enrichedPayouts = payoutRequests.map((req) => {
      const refProfile = profileMap.get(req.referrer_user_id);
      return {
        ...req,
        referrer_email: refProfile?.email ?? "Unknown",
        referrer_code: refProfile?.referral_code ?? "—",
      };
    });

    const enrichedTransactions = transactions.map((tx) => {
      const refProfile = profileMap.get(tx.user_id);
      return {
        ...tx,
        referrer_email: refProfile?.email ?? "Unknown",
        referrer_code: refProfile?.referral_code ?? "—",
      };
    });

    return NextResponse.json(
      {
        migrationPending: false,
        profiles: enrichedProfiles,
        commissions: enrichedCommissions,
        payoutRequests: enrichedPayouts,
        transactions: enrichedTransactions,
        missingCommissionOrdersCount,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("Admin referrals unexpected error:", err);
    return NextResponse.json(
      { error: "Failed to load referral records." },
      { status: 500 }
    );
  }
}
