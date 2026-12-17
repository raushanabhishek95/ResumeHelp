import { NextResponse } from "next/server";
import { getAuthoritativeGoogleUser } from "@/lib/google-auth-server";
import { REFERRAL_DISCOUNT_PERCENT } from "@/lib/pricing";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { isMissingReferralSchemaError } from "@/lib/referral-server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { validateReferralCodeSchema } from "@/lib/validation";

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const limit = checkRateLimit(`ref-validate:${ip}`, 30, 10 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many referral code checks. Please wait a few minutes." },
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

  const parsed = validateReferralCodeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        valid: false,
        error: parsed.error.issues[0]?.message ?? "Invalid referral code format.",
      },
      { status: 400 }
    );
  }

  try {
    const supabaseAdmin = getSupabaseAdmin();
    const { data: profile, error } = await supabaseAdmin
      .from("referral_profiles")
      .select("user_id, email, referral_code, is_active")
      .eq("referral_code", parsed.data.referral_code)
      .maybeSingle();

    if (isMissingReferralSchemaError(error)) {
      return NextResponse.json(
        {
          valid: false,
          error:
            "Referral program is not active yet. Please continue without a referral code.",
        },
        { status: 503 }
      );
    }

    if (error || !profile || !profile.is_active) {
      return NextResponse.json(
        { valid: false, error: "This referral code is invalid or inactive." },
        { status: 400 }
      );
    }

    const referrerEmail = String(profile.email ?? "").trim().toLowerCase();
    if (parsed.data.email && parsed.data.email === referrerEmail) {
      return NextResponse.json(
        {
          valid: false,
          error:
            "Self-referral is not allowed. You cannot use your own referral code.",
        },
        { status: 400 }
      );
    }

    const auth = await getAuthoritativeGoogleUser();
    if (
      auth.status === "authenticated" &&
      (auth.userId === profile.user_id || auth.email === referrerEmail)
    ) {
      return NextResponse.json(
        {
          valid: false,
          error:
            "Self-referral is not allowed. You cannot use your own referral code.",
        },
        { status: 400 }
      );
    }

    return NextResponse.json(
      {
        valid: true,
        referral_code: String(profile.referral_code),
        discount_percent: REFERRAL_DISCOUNT_PERCENT,
      },
      { status: 200 }
    );
  } catch (err) {
    console.error("Validate referral code error:", err);
    return NextResponse.json(
      { valid: false, error: "Could not verify referral code right now." },
      { status: 500 }
    );
  }
}
