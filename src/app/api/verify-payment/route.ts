import { NextResponse } from "next/server";
import { z } from "zod";
import { resolveOrderAmountPaise } from "@/lib/pricing";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import {
  getRazorpayClient,
  RazorpayConfigError,
  verifyRazorpaySignature,
} from "@/lib/razorpay";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export const runtime = "nodejs";

function extractRazorpayOrderId(ref: string | null | undefined): string | null {
  if (!ref) return null;
  const match = ref.match(/\border_[A-Za-z0-9]+\b/);
  return match ? match[0] : null;
}

function extractRazorpayPaymentId(
  ref: string | null | undefined
): string | null {
  if (!ref) return null;
  const match = ref.match(/\bpay_[A-Za-z0-9]+\b/);
  return match ? match[0] : null;
}

const verifyPaymentSchema = z.object({
  razorpay_order_id: z
    .string()
    .trim()
    .min(1, "Missing razorpay_order_id."),
  razorpay_payment_id: z
    .string()
    .trim()
    .min(1, "Missing razorpay_payment_id."),
  razorpay_signature: z
    .string()
    .trim()
    .min(1, "Missing razorpay_signature."),
  orderId: z.string().uuid("Invalid ResumeHelp order ID.").optional(),
});

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const limitResult = checkRateLimit(`razorpay-verify:${ip}`, 20, 10 * 60 * 1000);
  if (!limitResult.allowed) {
    return NextResponse.json(
      { error: "Too many verification attempts. Please wait a few minutes." },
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
    return NextResponse.json(
      { error: "Invalid request payload.", verified: false },
      { status: 400 }
    );
  }

  const parsed = verifyPaymentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ??
          "Missing payment verification fields.",
        verified: false,
      },
      { status: 400 }
    );
  }

  const {
    razorpay_order_id,
    razorpay_payment_id,
    razorpay_signature,
    orderId,
  } = parsed.data;

  let signatureValid = false;
  try {
    signatureValid = verifyRazorpaySignature({
      orderId: razorpay_order_id,
      paymentId: razorpay_payment_id,
      signature: razorpay_signature,
    });
  } catch (err) {
    if (err instanceof RazorpayConfigError) {
      return NextResponse.json(
        { error: err.message, verified: false },
        { status: 500 }
      );
    }
    return NextResponse.json(
      { error: "Payment signature check failed.", verified: false },
      { status: 500 }
    );
  }

  if (!signatureValid) {
    return NextResponse.json(
      { error: "Invalid payment signature. Order not marked as paid.", verified: false },
      { status: 400 }
    );
  }

  if (!orderId) {
    return NextResponse.json(
      {
        verified: true,
        razorpay_order_id,
        razorpay_payment_id,
      },
      { status: 200 }
    );
  }

  try {
    const supabaseAdmin = getSupabaseAdmin();

    interface ExistingVerifyOrder {
      id: string;
      selected_plan: string;
      addons: unknown;
      final_amount_paise?: number | null;
      payment_status: string;
      payment_reference: string | null;
      paid_at: string | null;
    }

    let existingOrder: ExistingVerifyOrder | null = null;
    const { data: extOrder, error: extFetchError } = await supabaseAdmin
      .from("resume_orders")
      .select(
        "id, selected_plan, addons, final_amount_paise, payment_status, payment_reference, paid_at"
      )
      .eq("id", orderId)
      .single();

    if (
      extFetchError &&
      (extFetchError.code === "42703" ||
        extFetchError.code === "PGRST204" ||
        /column .* does not exist|could not find the .* column/i.test(
          extFetchError.message ?? ""
        ))
    ) {
      const { data: legacyOrder, error: legacyFetchError } =
        await supabaseAdmin
          .from("resume_orders")
          .select(
            "id, selected_plan, addons, payment_status, payment_reference, paid_at"
          )
          .eq("id", orderId)
          .single();

      if (legacyFetchError || !legacyOrder) {
        return NextResponse.json(
          { error: "Matching order was not found.", verified: false },
          { status: 404 }
        );
      }
      existingOrder = legacyOrder;
    } else if (extFetchError || !extOrder) {
      return NextResponse.json(
        { error: "Matching order was not found.", verified: false },
        { status: 404 }
      );
    } else {
      existingOrder = extOrder;
    }

    const storedRzpOrderId = extractRazorpayOrderId(
      existingOrder.payment_reference
    );
    const storedRzpPaymentId = extractRazorpayPaymentId(
      existingOrder.payment_reference
    );

    if (
      (storedRzpOrderId && storedRzpOrderId !== razorpay_order_id) ||
      (existingOrder.payment_reference &&
        !storedRzpOrderId &&
        !storedRzpPaymentId &&
        existingOrder.payment_reference !== razorpay_order_id)
    ) {
      return NextResponse.json(
        {
          error: "Razorpay order does not match this ResumeHelp order.",
          verified: false,
        },
        { status: 400 }
      );
    }

    if (existingOrder.payment_status === "refunded") {
      return NextResponse.json(
        {
          error: "This order has been refunded and cannot be verified as paid.",
          verified: false,
        },
        { status: 409 }
      );
    }

    if (existingOrder.payment_status === "paid") {
      if (storedRzpPaymentId && storedRzpPaymentId !== razorpay_payment_id) {
        return NextResponse.json(
          {
            error: "This order has already been paid with another payment ID.",
            verified: false,
          },
          { status: 409 }
        );
      }
      return NextResponse.json(
        {
          verified: true,
          orderId: existingOrder.id,
          razorpay_order_id,
          razorpay_payment_id,
          payment_status: "paid",
          paid_at: existingOrder.paid_at,
        },
        { status: 200 }
      );
    }

    const expectedPaise = resolveOrderAmountPaise(existingOrder);
    let rzpPayment: {
      id: string;
      order_id?: string | null;
      amount: number | string;
      currency: string;
      status: string;
    };

    try {
      const razorpay = getRazorpayClient();
      rzpPayment = (await razorpay.payments.fetch(
        razorpay_payment_id
      )) as unknown as {
        id: string;
        order_id?: string | null;
        amount: number | string;
        currency: string;
        status: string;
      };
    } catch (rzpErr) {
      if (rzpErr instanceof RazorpayConfigError) {
        return NextResponse.json(
          { error: rzpErr.message, verified: false },
          { status: 500 }
        );
      }
      console.error("Razorpay payment fetch error:", rzpErr);
      return NextResponse.json(
        {
          error:
            "Could not verify captured payment status with Razorpay. Please try again.",
          verified: false,
        },
        { status: 502 }
      );
    }

    if (!rzpPayment.order_id || rzpPayment.order_id !== razorpay_order_id) {
      return NextResponse.json(
        {
          error: "Razorpay payment does not belong to this Razorpay order.",
          verified: false,
        },
        { status: 400 }
      );
    }

    if (String(rzpPayment.status).toLowerCase() !== "captured") {
      return NextResponse.json(
        {
          error: `Payment is not captured yet (status: ${rzpPayment.status}).`,
          verified: false,
        },
        { status: 400 }
      );
    }

    if (String(rzpPayment.currency).toUpperCase() !== "INR") {
      return NextResponse.json(
        {
          error: `Unsupported payment currency (${rzpPayment.currency}). Expected INR.`,
          verified: false,
        },
        { status: 400 }
      );
    }

    if (Number(rzpPayment.amount) !== expectedPaise) {
      return NextResponse.json(
        {
          error:
            "Captured payment amount does not match the expected order amount.",
          verified: false,
        },
        { status: 400 }
      );
    }

    // DB trigger trg_resume_orders_auto_credit_commission handles commission crediting on 'paid'
    const paidAtIso = new Date().toISOString();
    const { data: updatedRows, error: updateError } = await supabaseAdmin
      .from("resume_orders")
      .update({
        payment_status: "paid",
        payment_reference: `${razorpay_payment_id} (${razorpay_order_id})`,
        paid_at: paidAtIso,
      })
      .eq("id", orderId)
      .neq("payment_status", "paid")
      .neq("payment_status", "refunded")
      .select("id, paid_at");

    if (updateError) {
      console.error("Failed to mark order paid in Supabase:", updateError);
      return NextResponse.json(
        {
          error:
            "Payment verified, but saving order status failed. Contact support with your Payment ID.",
          verified: false,
        },
        { status: 500 }
      );
    }

    if (!updatedRows || updatedRows.length === 0) {
      const { data: latestOrder } = await supabaseAdmin
        .from("resume_orders")
        .select("id, payment_status, payment_reference, paid_at")
        .eq("id", orderId)
        .single();

      if (
        latestOrder &&
        latestOrder.payment_status === "paid" &&
        (!latestOrder.payment_reference ||
          (latestOrder.payment_reference.includes(razorpay_order_id) &&
            latestOrder.payment_reference.includes(razorpay_payment_id)))
      ) {
        return NextResponse.json(
          {
            verified: true,
            orderId: latestOrder.id,
            razorpay_order_id,
            razorpay_payment_id,
            payment_status: "paid",
            paid_at: latestOrder.paid_at,
          },
          { status: 200 }
        );
      }

      return NextResponse.json(
        {
          error: "Order payment state changed before verification could complete.",
          verified: false,
        },
        { status: 409 }
      );
    }

    return NextResponse.json(
      {
        verified: true,
        orderId,
        razorpay_order_id,
        razorpay_payment_id,
        payment_status: "paid",
        paid_at: updatedRows[0].paid_at ?? paidAtIso,
      },
      { status: 200 }
    );
  } catch (err) {
    console.error("Verify payment DB error:", err);
    return NextResponse.json(
      { error: "Unable to complete payment verification.", verified: false },
      { status: 500 }
    );
  }
}
