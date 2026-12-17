import { NextResponse } from "next/server";
import { getAuthoritativeGoogleUser } from "@/lib/google-auth-server";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { isMissingReferralSchemaError } from "@/lib/referral-server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { referralWithdrawSchema } from "@/lib/validation";

export async function POST(request: Request) {
  const auth = await getAuthoritativeGoogleUser();
  if (auth.status === "unauthenticated") {
    return NextResponse.json(
      { error: "Please sign in with Google to request a withdrawal." },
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
  const userLimit = checkRateLimit(
    `ref-withdraw-user:${auth.userId}`,
    5,
    10 * 60 * 1000
  );
  const ipLimit = checkRateLimit(`ref-withdraw-ip:${ip}`, 10, 10 * 60 * 1000);
  if (!userLimit.allowed || !ipLimit.allowed) {
    const retry = Math.max(
      userLimit.retryAfterSeconds,
      ipLimit.retryAfterSeconds
    );
    return NextResponse.json(
      {
        error:
          "Too many withdrawal attempts. Please wait a few minutes and check your withdrawal history.",
      },
      {
        status: 429,
        headers: { "Retry-After": String(retry) },
      }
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

  const parsed = referralWithdrawSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ?? "Invalid withdrawal parameters.",
      },
      { status: 400 }
    );
  }

  try {
    const supabaseAdmin = getSupabaseAdmin();

    // Ensure profile exists cleanly if user requests right away
    const { data: rpcData, error: rpcError } = await supabaseAdmin.rpc(
      "request_referral_withdrawal",
      {
        p_user_id: auth.userId,
        p_amount_paise: parsed.data.amount_paise,
        p_upi_id: parsed.data.upi_id,
      }
    );

    if (isMissingReferralSchemaError(rpcError)) {
      return NextResponse.json(
        { error: "Referral system database migration has not been applied yet." },
        { status: 503 }
      );
    }

    if (rpcError) {
      const msg = rpcError.message ?? "";
      if (/minimum withdrawal/i.test(msg)) {
        return NextResponse.json(
          { error: "Minimum withdrawal amount is ₹50." },
          { status: 400 }
        );
      }
      if (/insufficient available wallet balance/i.test(msg)) {
        return NextResponse.json(
          {
            error:
              "Insufficient available wallet balance for this withdrawal amount.",
          },
          { status: 400 }
        );
      }
      if (/active referral profile/i.test(msg)) {
        return NextResponse.json(
          { error: "Your referral profile is inactive or missing." },
          { status: 403 }
        );
      }
      if (/valid upi id/i.test(msg)) {
        return NextResponse.json(
          { error: "Please enter a valid UPI ID." },
          { status: 400 }
        );
      }

      console.error("Withdrawal RPC error:", rpcError);
      return NextResponse.json(
        { error: "Could not submit your withdrawal request. Please try again." },
        { status: 500 }
      );
    }

    const row = Array.isArray(rpcData) ? rpcData[0] : rpcData;
    return NextResponse.json(
      {
        request_id: row?.request_id ?? null,
        available_after_paise: Number(row?.available_after_paise ?? 0),
        message:
          "Withdrawal request submitted! Your payout amount has been reserved and will be processed manually via UPI.",
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Referral withdraw error:", err);
    return NextResponse.json(
      { error: "Unable to process withdrawal request right now." },
      { status: 500 }
    );
  }
}
