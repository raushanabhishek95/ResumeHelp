import { NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import {
  RazorpayConfigError,
  verifyRazorpaySignature,
} from "@/lib/razorpay";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export const runtime = "nodejs";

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
    const { data: existingOrder, error: fetchError } = await supabaseAdmin
      .from("resume_orders")
      .select("id, payment_status, payment_reference, paid_at")
      .eq("id", orderId)
      .single();

    if (fetchError || !existingOrder) {
      return NextResponse.json(
        { error: "Matching order was not found.", verified: false },
        { status: 404 }
      );
    }

    if (
      existingOrder.payment_status === "paid" &&
      (!existingOrder.payment_reference ||
        existingOrder.payment_reference.includes(razorpay_order_id))
    ) {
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

    if (
      existingOrder.payment_reference &&
      existingOrder.payment_reference !== razorpay_order_id
    ) {
      return NextResponse.json(
        {
          error: "Razorpay order does not match this ResumeHelp order.",
          verified: false,
        },
        { status: 400 }
      );
    }

    const paidAtIso = new Date().toISOString();
    const { error: updateError } = await supabaseAdmin
      .from("resume_orders")
      .update({
        payment_status: "paid",
        payment_reference: `${razorpay_payment_id} (${razorpay_order_id})`,
        paid_at: paidAtIso,
      })
      .eq("id", orderId);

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

    return NextResponse.json(
      {
        verified: true,
        orderId,
        razorpay_order_id,
        razorpay_payment_id,
        payment_status: "paid",
        paid_at: paidAtIso,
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
