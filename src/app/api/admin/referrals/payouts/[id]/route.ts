import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { isMissingReferralSchemaError } from "@/lib/referral-server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { adminProcessPayoutSchema } from "@/lib/validation";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getAdminSession();
  if (!session.authorized) {
    const status = session.reason === "forbidden" ? 403 : 401;
    return NextResponse.json({ error: "Unauthorized" }, { status });
  }

  const { id } = await context.params;
  if (!id) {
    return NextResponse.json(
      { error: "Missing payout request ID." },
      { status: 400 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid request payload." },
      { status: 400 }
    );
  }

  const parsed = adminProcessPayoutSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid payout action." },
      { status: 400 }
    );
  }

  try {
    const supabaseAdmin = getSupabaseAdmin();
    const { data, error } = await supabaseAdmin.rpc(
      "process_referral_payout_request",
      {
        p_request_id: id,
        p_action: parsed.data.action,
        p_transaction_reference: parsed.data.transaction_reference || null,
        p_admin_notes: parsed.data.admin_notes || null,
      }
    );

    if (isMissingReferralSchemaError(error)) {
      return NextResponse.json(
        { error: "Referral database migration has not been applied yet." },
        { status: 503 }
      );
    }

    if (error) {
      const msg = error.message ?? "Could not process payout request.";
      if (
        /not found|already been processed|required|insufficient net settled balance|invalid payout action/i.test(
          msg
        )
      ) {
        return NextResponse.json({ error: msg }, { status: 400 });
      }
      console.error("Admin payout RPC error:", error);
      return NextResponse.json(
        { error: "Failed to process payout request." },
        { status: 500 }
      );
    }

    const updated = Array.isArray(data) ? data[0] : data;
    return NextResponse.json({
      payoutRequest: updated,
      message:
        parsed.data.action === "paid"
          ? "Payout marked as paid and recorded on wallet ledger."
          : "Payout request rejected and reserved balance released back to wallet.",
    });
  } catch (err) {
    console.error("Admin process payout error:", err);
    return NextResponse.json(
      { error: "Unable to process payout request right now." },
      { status: 500 }
    );
  }
}
