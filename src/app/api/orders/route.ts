import { NextResponse } from "next/server";
import { resolveMimeType } from "@/lib/file-validation";
import {
  calculateOrderPricingPaise,
  PricingError,
} from "@/lib/pricing";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  deleteUploadedResume,
  verifyUploadedResume,
} from "@/lib/supabase/storage-server";
import { paidOrderSchema } from "@/lib/validation";

interface DbErrorLike {
  code?: string;
  message?: string;
}

function isMissingColumnError(error: DbErrorLike | null | undefined): boolean {
  if (!error) return false;
  return (
    error.code === "42703" ||
    error.code === "PGRST204" ||
    /column .* does not exist|could not find the .* column/i.test(
      error.message ?? ""
    )
  );
}

function isMissingTableError(error: DbErrorLike | null | undefined): boolean {
  if (!error) return false;
  return (
    error.code === "42P01" ||
    error.code === "PGRST205" ||
    /relation .* does not exist|could not find the table/i.test(
      error.message ?? ""
    )
  );
}

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const limitResult = checkRateLimit(`orders:${ip}`, 10, 10 * 60 * 1000);
  if (!limitResult.allowed) {
    return NextResponse.json(
      { error: "Too many submissions. Please wait a few minutes and try again." },
      {
        status: 429,
        headers: { "Retry-After": String(limitResult.retryAfterSeconds) },
      }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
  }

  const parsed = paidOrderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message ?? "Please check your form details.",
        issues: parsed.error.issues,
      },
      { status: 400 }
    );
  }

  const data = parsed.data;

  try {
    const fileCheck = await verifyUploadedResume(data.resume_file_path, "orders/");
    if (!fileCheck.ok) {
      return NextResponse.json({ error: fileCheck.error }, { status: 400 });
    }

    const pricing = calculateOrderPricingPaise({
      planValue: data.selected_plan,
      addonsValue: data.addons,
      hasReferralDiscount: Boolean(data.referral_code),
      hasGroupDiscount: data.group_discount_requested,
    });

    const supabaseAdmin = getSupabaseAdmin();
    const mimeType = resolveMimeType(
      data.resume_original_name,
      data.resume_mime_type
    );

    let referrerUserId: string | null = null;
    let verifiedReferralCode: string | null = null;
    let referralAttributionTimestamp: string | null = null;

    if (data.referral_code) {
      const { data: profile, error: profileErr } = await supabaseAdmin
        .from("referral_profiles")
        .select("user_id, email, referral_code, is_active")
        .eq("referral_code", data.referral_code)
        .maybeSingle();

      if (isMissingTableError(profileErr)) {
        await deleteUploadedResume(data.resume_file_path);
        return NextResponse.json(
          {
            error:
              "Referral discounts are not active yet. Please submit without a referral code.",
          },
          { status: 503 }
        );
      }

      if (profileErr || !profile || !profile.is_active) {
        await deleteUploadedResume(data.resume_file_path);
        return NextResponse.json(
          { error: "This referral code is invalid or inactive." },
          { status: 400 }
        );
      }

      const referrerEmail = String(profile.email ?? "").trim().toLowerCase();
      if (data.email === referrerEmail) {
        await deleteUploadedResume(data.resume_file_path);
        return NextResponse.json(
          {
            error:
              "Self-referral is not allowed. You cannot apply your own referral code.",
          },
          { status: 400 }
        );
      }

      try {
        const supabaseServer = await createSupabaseServerClient();
        const {
          data: { user: authUser },
        } = await supabaseServer.auth.getUser();

        if (
          authUser &&
          (authUser.id === profile.user_id ||
            (authUser.email &&
              authUser.email.trim().toLowerCase() === referrerEmail))
        ) {
          await deleteUploadedResume(data.resume_file_path);
          return NextResponse.json(
            {
              error:
                "Self-referral is not allowed. You cannot apply your own referral code.",
            },
            { status: 400 }
          );
        }
      } catch {
        // Guest checkouts without auth cookies proceed safely
      }

      referrerUserId = String(profile.user_id);
      verifiedReferralCode = String(profile.referral_code);
      referralAttributionTimestamp = new Date().toISOString();
    }

    const baseOrderPayload = {
      full_name: data.full_name,
      email: data.email,
      whatsapp_number: data.whatsapp_number,
      college_university: data.college_university,
      degree_specialisation: data.degree_specialisation,
      graduation_year: data.graduation_year,
      career_status: data.career_status,
      target_job_role: data.target_job_role,
      additional_requirements: data.additional_requirements || null,
      selected_plan: pricing.dbPlanValue,
      addons: pricing.dbAddonValues,
      resume_file_path: data.resume_file_path,
      resume_original_name: data.resume_original_name,
      resume_mime_type: mimeType,
      resume_size_bytes: fileCheck.sizeBytes,
      information_consent: true,
      privacy_consent: true,
      payment_status: "pending",
      payment_reference: null,
      paid_at: null,
      order_status: "new",
      admin_notes: null,
    };

    const extendedOrderPayload = {
      ...baseOrderPayload,
      referral_code: verifiedReferralCode,
      referrer_user_id: referrerUserId,
      original_subtotal_paise: pricing.originalSubtotalPaise,
      referral_discount_paise: pricing.referralDiscountPaise,
      final_amount_paise: pricing.finalAmountPaise,
      referral_attribution_timestamp: referralAttributionTimestamp,
    };

    let inserted: {
      id: string;
      selected_plan: string;
      addons: string[];
      payment_status: string;
      order_status: string;
      created_at: string;
      original_subtotal_paise?: number | null;
      referral_discount_paise?: number | null;
      final_amount_paise?: number | null;
      referral_code?: string | null;
    } | null = null;

    const { data: extInserted, error: extInsertError } = await supabaseAdmin
      .from("resume_orders")
      .insert(extendedOrderPayload)
      .select(
        "id, selected_plan, addons, original_subtotal_paise, referral_discount_paise, final_amount_paise, referral_code, payment_status, order_status, created_at"
      )
      .single();

    if (extInsertError) {
      if (!verifiedReferralCode && isMissingColumnError(extInsertError)) {
        // Migration not applied yet: safely insert pre-migration base columns without losing non-referral checkout
        const { data: legacyInserted, error: legacyInsertError } =
          await supabaseAdmin
            .from("resume_orders")
            .insert(baseOrderPayload)
            .select(
              "id, selected_plan, addons, payment_status, order_status, created_at"
            )
            .single();

        if (legacyInsertError || !legacyInserted) {
          console.error("Failed to insert legacy resume order:", legacyInsertError);
          await deleteUploadedResume(data.resume_file_path);
          return NextResponse.json(
            { error: "Could not save your order. Please try again." },
            { status: 500 }
          );
        }

        inserted = legacyInserted;
      } else if (verifiedReferralCode && isMissingColumnError(extInsertError)) {
        await deleteUploadedResume(data.resume_file_path);
        return NextResponse.json(
          {
            error:
              "Referral discounts are not active yet. Please submit without a referral code.",
          },
          { status: 503 }
        );
      } else if (
        extInsertError.code === "P0001" ||
        extInsertError.code === "23514" ||
        extInsertError.code === "23503"
      ) {
        console.error("Order rejected by database integrity check:", extInsertError);
        await deleteUploadedResume(data.resume_file_path);
        return NextResponse.json(
          {
            error:
              "Invalid order pricing or referral details. Please refresh and try again.",
          },
          { status: 400 }
        );
      } else {
        console.error("Failed to insert resume order:", extInsertError);
        await deleteUploadedResume(data.resume_file_path);
        return NextResponse.json(
          { error: "Could not save your order. Please try again." },
          { status: 500 }
        );
      }
    } else {
      inserted = extInserted;
    }

    if (!inserted) {
      await deleteUploadedResume(data.resume_file_path);
      return NextResponse.json(
        { error: "Could not save your order. Please try again." },
        { status: 500 }
      );
    }

    const finalAmountPaise =
      typeof inserted.final_amount_paise === "number"
        ? inserted.final_amount_paise
        : pricing.finalAmountPaise;

    return NextResponse.json(
      {
        orderId: inserted.id,
        selected_plan: inserted.selected_plan,
        addons: inserted.addons,
        total_amount: finalAmountPaise / 100,
        original_subtotal_paise:
          inserted.original_subtotal_paise ?? pricing.originalSubtotalPaise,
        referral_discount_paise:
          inserted.referral_discount_paise ?? pricing.referralDiscountPaise,
        final_amount_paise: finalAmountPaise,
        referral_code: inserted.referral_code ?? verifiedReferralCode,
        payment_status: inserted.payment_status,
        order_status: inserted.order_status,
        created_at: inserted.created_at,
      },
      { status: 201 }
    );
  } catch (err) {
    if (err instanceof PricingError) {
      await deleteUploadedResume(data.resume_file_path);
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    console.error("Order submission error:", err);
    await deleteUploadedResume(data.resume_file_path);
    return NextResponse.json(
      { error: "Unable to process your order right now. Please try again." },
      { status: 500 }
    );
  }
}
