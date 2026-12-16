import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdminSession } from "@/lib/admin-auth";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import {
  getRazorpayClient,
  RazorpayConfigError,
  verifyRazorpaySignature,
} from "@/lib/razorpay";

export const runtime = "nodejs";

const LIVE_TEST_AMOUNT_PAISE = 100;

const verifyLiveTestSchema = z.object({
  razorpay_order_id: z.string().trim().min(1, "Missing razorpay_order_id."),
  razorpay_payment_id: z
    .string()
    .trim()
    .min(1, "Missing razorpay_payment_id."),
  razorpay_signature: z.string().trim().min(1, "Missing razorpay_signature."),
});

const verifiedOrderIds = new Set<string>();
const verifiedPaymentIds = new Set<string>();

export async function POST(request: Request) {
  const session = await getAdminSession();
  if (!session.authorized || !session.email) {
    const status = session.reason === "forbidden" ? 403 : 401;
    return NextResponse.json({ error: "Unauthorized" }, { status });
  }

  const ip = getClientIp(request);
  const limitResult = checkRateLimit(
    `admin-live-pay-verify:${session.email}:${ip}`,
    15,
    10 * 60 * 1000
  );
  if (!limitResult.allowed) {
    return NextResponse.json(
      { error: "Too many verification requests. Please wait a few minutes." },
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

  const parsed = verifyLiveTestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ??
          "Missing payment verification parameters.",
        verified: false,
      },
      { status: 400 }
    );
  }

  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } =
    parsed.data;

  if (
    verifiedOrderIds.has(razorpay_order_id) ||
    verifiedPaymentIds.has(razorpay_payment_id)
  ) {
    return NextResponse.json(
      {
        error: "Duplicate verification blocked. This payment is already verified.",
        verified: false,
      },
      { status: 409 }
    );
  }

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
        { status: 401 }
      );
    }
    return NextResponse.json(
      { error: "Could not verify payment signature.", verified: false },
      { status: 500 }
    );
  }

  if (!signatureValid) {
    return NextResponse.json(
      { error: "Invalid payment signature.", verified: false },
      { status: 400 }
    );
  }

  try {
    const razorpay = getRazorpayClient();
    const payment = await razorpay.payments.fetch(razorpay_payment_id);

    if (
      Number(payment.amount) !== LIVE_TEST_AMOUNT_PAISE ||
      payment.order_id !== razorpay_order_id
    ) {
      return NextResponse.json(
        {
          error: "Fetched payment details do not match the ₹1.00 live test order.",
          verified: false,
        },
        { status: 400 }
      );
    }

    if (payment.status === "failed") {
      return NextResponse.json(
        { error: "Payment status is failed on Razorpay.", verified: false },
        { status: 400 }
      );
    }

    verifiedOrderIds.add(razorpay_order_id);
    verifiedPaymentIds.add(razorpay_payment_id);

    return NextResponse.json(
      {
        verified: true,
        paymentId: payment.id,
        orderId: razorpay_order_id,
        amountPaise: Number(payment.amount),
        currency: String(payment.currency || "INR"),
        method: String(payment.method || "unknown"),
        status: String(payment.status || "captured"),
      },
      { status: 200 }
    );
  } catch (err) {
    const record = (err ?? {}) as { statusCode?: unknown };
    console.error("Admin live payment fetch error:", {
      httpStatusCode:
        typeof record.statusCode === "number" ? record.statusCode : 500,
    });
    return NextResponse.json(
      {
        error:
          "Signature matched, but could not confirm payment details with Razorpay.",
        verified: false,
      },
      { status: 502 }
    );
  }
}
