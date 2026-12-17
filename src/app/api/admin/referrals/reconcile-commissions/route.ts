import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { isMissingReferralSchemaError } from "@/lib/referral-server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export async function POST() {
  const session = await getAdminSession();
  if (!session.authorized) {
    const status = session.reason === "forbidden" ? 403 : 401;
    return NextResponse.json({ error: "Unauthorized" }, { status });
  }

  try {
    const supabaseAdmin = getSupabaseAdmin();
    const { data, error } = await supabaseAdmin.rpc(
      "reconcile_missing_referral_commissions",
      { p_limit: 100 }
    );

    if (isMissingReferralSchemaError(error)) {
      return NextResponse.json(
        { error: "Referral database migration has not been applied yet." },
        { status: 503 }
      );
    }

    if (error) {
      console.error("Reconcile missing commissions RPC error:", error);
      return NextResponse.json(
        { error: "Could not reconcile missing commissions." },
        { status: 500 }
      );
    }

    const results = Array.isArray(data) ? data : [];
    const creditedCount = results.filter((r) => Boolean(r.credited)).length;

    return NextResponse.json({
      processedCount: results.length,
      creditedCount,
      results,
      message:
        creditedCount > 0
          ? `Recovered ${creditedCount} missing referral commission${creditedCount === 1 ? "" : "s"}.`
          : "All paid referred orders already have their commissions.",
    });
  } catch (err) {
    console.error("Reconcile missing commissions error:", err);
    return NextResponse.json(
      { error: "Failed to run commission recovery." },
      { status: 500 }
    );
  }
}
