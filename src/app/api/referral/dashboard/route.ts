import { NextResponse } from "next/server";
import { getAuthoritativeGoogleUser } from "@/lib/google-auth-server";
import {
  getAddonLabels,
  getPlanLabel,
  MINIMUM_WITHDRAWAL_PAISE,
  REFERRAL_DISCOUNT_PERCENT,
} from "@/lib/pricing";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import {
  formatMaskedCustomerName,
  isMissingReferralSchemaError,
} from "@/lib/referral-server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export async function GET(request: Request) {
  const auth = await getAuthoritativeGoogleUser();
  if (auth.status === "unauthenticated") {
    return NextResponse.json(
      { error: "Please sign in with Google to view your referral dashboard." },
      { status: 401 }
    );
  }
  if (auth.status === "wrong_provider") {
    return NextResponse.json(
      { error: "Please sign in with a Google account." },
      { status: 403 }
    );
  }

  const ip = getClientIp(request);
  const limit = checkRateLimit(
    `ref-dashboard:${auth.userId}:${ip}`,
    60,
    10 * 60 * 1000
  );
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many requests. Please wait a moment and refresh." },
      {
        status: 429,
        headers: { "Retry-After": String(limit.retryAfterSeconds) },
      }
    );
  }

  try {
    const supabaseAdmin = getSupabaseAdmin();

    const { data: profileData, error: profileErr } = await supabaseAdmin.rpc(
      "create_or_get_referral_profile",
      {
        p_user_id: auth.userId,
        p_email: auth.email,
      }
    );

    if (isMissingReferralSchemaError(profileErr)) {
      return NextResponse.json(
        { error: "Referral system database migration has not been applied yet." },
        { status: 503 }
      );
    }

    const profile = Array.isArray(profileData) ? profileData[0] : profileData;
    if (profileErr || !profile) {
      console.error("Failed to create/get referral profile:", profileErr);
      return NextResponse.json(
        { error: "Could not initialize your referral account." },
        { status: 500 }
      );
    }

    const [walletRes, commissionsRes, payoutsRes, txRes] = await Promise.all([
      supabaseAdmin.rpc("get_referral_wallet_summary", {
        p_user_id: auth.userId,
      }),
      supabaseAdmin
        .from("referral_commissions")
        .select(
          "id, order_id, commission_amount_paise, commission_breakdown, status, created_at, reversed_at"
        )
        .eq("referrer_user_id", auth.userId)
        .order("created_at", { ascending: false }),
      supabaseAdmin
        .from("referral_payout_requests")
        .select(
          "id, amount_paise, upi_id, status, transaction_reference, admin_notes, created_at, processed_at"
        )
        .eq("referrer_user_id", auth.userId)
        .order("created_at", { ascending: false }),
      supabaseAdmin
        .from("wallet_transactions")
        .select(
          "id, transaction_type, amount_paise, reference_type, description, created_at"
        )
        .eq("user_id", auth.userId)
        .order("created_at", { ascending: false })
        .limit(50),
    ]);

    if (walletRes.error) {
      console.error("Wallet summary RPC error:", walletRes.error);
      return NextResponse.json(
        { error: "Could not load referral wallet summary." },
        { status: 500 }
      );
    }

    const walletRow = Array.isArray(walletRes.data)
      ? walletRes.data[0]
      : walletRes.data;

    const commissionRows = commissionsRes.data ?? [];
    const orderIds = Array.from(
      new Set(commissionRows.map((c) => c.order_id).filter(Boolean))
    );

    const orderMetaMap = new Map<
      string,
      {
        customer_label: string;
        plan_label: string;
        addon_labels: string[];
        paid_at: string | null;
      }
    >();

    if (orderIds.length > 0) {
      // Strictly select redacted display fields only (never buyer PII/resume path)
      const { data: orderMetaRows } = await supabaseAdmin
        .from("resume_orders")
        .select("id, full_name, selected_plan, addons, paid_at")
        .in("id", orderIds);

      for (const row of orderMetaRows ?? []) {
        orderMetaMap.set(row.id, {
          customer_label: formatMaskedCustomerName(row.full_name),
          plan_label: getPlanLabel(row.selected_plan),
          addon_labels: getAddonLabels(row.addons),
          paid_at: row.paid_at ?? null,
        });
      }
    }

    const commissions = commissionRows.map((row) => {
      const meta = orderMetaMap.get(row.order_id);
      return {
        id: row.id,
        order_ref: String(row.order_id).slice(0, 8).toUpperCase(),
        commission_amount_paise: Number(row.commission_amount_paise ?? 0),
        commission_breakdown: row.commission_breakdown,
        status: row.status,
        created_at: row.created_at,
        reversed_at: row.reversed_at ?? null,
        customer_label: meta?.customer_label ?? "Customer",
        plan_label: meta?.plan_label ?? "Resume Plan",
        addon_labels: meta?.addon_labels ?? [],
      };
    });

    const successfulReferrals = commissions.filter(
      (c) => c.status === "available"
    ).length;
    const reversedCount = commissions.filter(
      (c) => c.status === "reversed"
    ).length;

    return NextResponse.json(
      {
        profile: {
          email: profile.email,
          referral_code: profile.referral_code,
          upi_id: profile.upi_id ?? null,
          is_active: Boolean(profile.is_active),
          created_at: profile.created_at,
        },
        wallet: {
          total_earned_paise: Number(walletRow?.total_earned_paise ?? 0),
          reversed_paise: Number(walletRow?.reversed_paise ?? 0),
          available_balance_paise: Number(walletRow?.available_balance_paise ?? 0),
          reserved_balance_paise: Number(walletRow?.reserved_balance_paise ?? 0),
          paid_out_paise: Number(walletRow?.paid_out_paise ?? 0),
          minimum_withdrawal_paise: MINIMUM_WITHDRAWAL_PAISE,
        },
        rules: {
          discount_percent: REFERRAL_DISCOUNT_PERCENT,
          minimum_withdrawal_paise: MINIMUM_WITHDRAWAL_PAISE,
        },
        stats: {
          successful_referrals: successfulReferrals,
          total_commissions_count: commissions.length,
          reversed_commissions_count: reversedCount,
        },
        commissions,
        payout_requests: payoutsRes.data ?? [],
        transactions: txRes.data ?? [],
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("Referral dashboard error:", err);
    return NextResponse.json(
      { error: "Unable to load referral dashboard." },
      { status: 500 }
    );
  }
}
