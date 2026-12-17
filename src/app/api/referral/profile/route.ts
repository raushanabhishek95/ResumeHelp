import { NextResponse } from "next/server";
import { getAuthoritativeGoogleUser } from "@/lib/google-auth-server";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { isMissingReferralSchemaError } from "@/lib/referral-server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { referralProfilePatchSchema } from "@/lib/validation";

export async function GET() {
  const auth = await getAuthoritativeGoogleUser();
  if (auth.status === "unauthenticated") {
    return NextResponse.json(
      { error: "Please sign in with Google to view your referral profile." },
      { status: 401 }
    );
  }
  if (auth.status === "wrong_provider") {
    return NextResponse.json(
      { error: "Please sign in with a Google account." },
      { status: 403 }
    );
  }

  try {
    const supabaseAdmin = getSupabaseAdmin();
    const { data, error } = await supabaseAdmin.rpc(
      "create_or_get_referral_profile",
      {
        p_user_id: auth.userId,
        p_email: auth.email,
      }
    );

    if (isMissingReferralSchemaError(error)) {
      return NextResponse.json(
        { error: "Referral system database migration has not been applied yet." },
        { status: 503 }
      );
    }

    const profile = Array.isArray(data) ? data[0] : data;
    if (error || !profile) {
      console.error("Referral profile RPC error:", error);
      return NextResponse.json(
        { error: "Could not load referral profile." },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        profile: {
          email: profile.email,
          referral_code: profile.referral_code,
          upi_id: profile.upi_id ?? null,
          is_active: Boolean(profile.is_active),
          created_at: profile.created_at,
        },
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("Referral profile GET error:", err);
    return NextResponse.json(
      { error: "Unable to load referral profile." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  const auth = await getAuthoritativeGoogleUser();
  if (auth.status === "unauthenticated") {
    return NextResponse.json(
      { error: "Please sign in with Google to update your UPI ID." },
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
    `ref-profile-patch:${auth.userId}:${ip}`,
    15,
    10 * 60 * 1000
  );
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many profile updates. Please wait a few minutes." },
      {
        status: 429,
        headers: { "Retry-After": String(limit.retryAfterSeconds) },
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

  const parsed = referralProfilePatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid UPI ID." },
      { status: 400 }
    );
  }

  try {
    const supabaseAdmin = getSupabaseAdmin();
    const { error: ensureErr } = await supabaseAdmin.rpc(
      "create_or_get_referral_profile",
      {
        p_user_id: auth.userId,
        p_email: auth.email,
      }
    );

    if (isMissingReferralSchemaError(ensureErr)) {
      return NextResponse.json(
        { error: "Referral system database migration has not been applied yet." },
        { status: 503 }
      );
    }
    if (ensureErr) {
      return NextResponse.json(
        { error: "Could not load referral profile." },
        { status: 500 }
      );
    }

    const { data: updated, error: updateErr } = await supabaseAdmin
      .from("referral_profiles")
      .update({ upi_id: parsed.data.upi_id })
      .eq("user_id", auth.userId)
      .select("email, referral_code, upi_id, is_active, created_at")
      .single();

    if (updateErr || !updated) {
      console.error("Failed to update referral UPI ID:", updateErr);
      return NextResponse.json(
        { error: "Could not update UPI ID. Please check format and try again." },
        { status: 400 }
      );
    }

    return NextResponse.json(
      { profile: updated },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("Referral profile PATCH error:", err);
    return NextResponse.json(
      { error: "Unable to update UPI ID." },
      { status: 500 }
    );
  }
}
