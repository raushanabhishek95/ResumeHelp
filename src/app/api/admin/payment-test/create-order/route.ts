import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import {
  getRazorpayClient,
  getRazorpayConfig,
  getRazorpayDiagnostics,
  RazorpayConfigError,
} from "@/lib/razorpay";

export const runtime = "nodejs";

const LIVE_TEST_AMOUNT_PAISE = 100; // Fixed ₹1.00 on server
const LIVE_TEST_CURRENCY = "INR";

const inFlightAdmins = new Set<string>();
const pendingOrderByAdmin = new Map<
  string,
  { orderId: string; amount: number; currency: string; expiresAt: number }
>();

export async function POST(request: Request) {
  const session = await getAdminSession();
  if (!session.authorized || !session.email) {
    const status = session.reason === "forbidden" ? 403 : 401;
    return NextResponse.json({ error: "Unauthorized" }, { status });
  }

  const adminEmail = session.email;
  if (inFlightAdmins.has(adminEmail)) {
    return NextResponse.json(
      { error: "An order request is already in progress. Please wait." },
      { status: 429 }
    );
  }

  const ip = getClientIp(request);
  const limitResult = checkRateLimit(
    `admin-live-pay-test:${adminEmail}:${ip}`,
    10,
    10 * 60 * 1000
  );
  if (!limitResult.allowed) {
    return NextResponse.json(
      { error: "Too many verification attempts. Please wait a few minutes." },
      {
        status: 429,
        headers: { "Retry-After": String(limitResult.retryAfterSeconds) },
      }
    );
  }

  // Strictly ignore any client-supplied amount; optionally allow forceNew flag when retrying after failure.
  let forceNew = false;
  try {
    const body = (await request.json().catch(() => ({}))) as {
      forceNew?: unknown;
    };
    forceNew = body?.forceNew === true;
  } catch {
    forceNew = false;
  }

  inFlightAdmins.add(adminEmail);

  try {
    const { keyId } = getRazorpayConfig();
    const existingPending = pendingOrderByAdmin.get(adminEmail);

    if (
      !forceNew &&
      existingPending &&
      existingPending.expiresAt > Date.now()
    ) {
      return NextResponse.json(
        {
          order_id: existingPending.orderId,
          amount: existingPending.amount,
          currency: existingPending.currency,
          key_id: keyId,
          reused: true,
        },
        { status: 200 }
      );
    }

    const razorpay = getRazorpayClient();
    const receipt = `rhlive_${crypto.randomUUID().replace(/-/g, "").slice(0, 24)}`;

    const rzpOrder = await razorpay.orders.create({
      amount: LIVE_TEST_AMOUNT_PAISE,
      currency: LIVE_TEST_CURRENCY,
      receipt,
      notes: {
        purpose: "admin_live_verification_1_inr",
      },
    });

    pendingOrderByAdmin.set(adminEmail, {
      orderId: rzpOrder.id,
      amount: LIVE_TEST_AMOUNT_PAISE,
      currency: LIVE_TEST_CURRENCY,
      expiresAt: Date.now() + 15 * 60 * 1000,
    });

    return NextResponse.json(
      {
        order_id: rzpOrder.id,
        amount: Number(rzpOrder.amount),
        currency: rzpOrder.currency,
        key_id: keyId,
        reused: false,
      },
      { status: 200 }
    );
  } catch (err) {
    const diagnostics = getRazorpayDiagnostics();

    if (err instanceof RazorpayConfigError) {
      console.error("Admin live payment test config error:", diagnostics);
      return NextResponse.json({ error: err.message }, { status: 401 });
    }

    const record = (err ?? {}) as {
      statusCode?: unknown;
      error?: { code?: unknown; description?: unknown };
    };
    const statusCode =
      typeof record.statusCode === "number" ? record.statusCode : 500;

    console.error("Admin live payment test create-order error:", {
      ...diagnostics,
      httpStatusCode: statusCode,
      razorpayErrorCode:
        typeof record.error?.code === "string" ? record.error.code : null,
      razorpayErrorDescription:
        typeof record.error?.description === "string"
          ? record.error.description
          : null,
    });

    if (statusCode === 401) {
      return NextResponse.json(
        { error: "Payment gateway authentication failed." },
        { status: 401 }
      );
    }

    return NextResponse.json(
      { error: "Could not create ₹1.00 Razorpay order. Please try again." },
      { status: 500 }
    );
  } finally {
    inFlightAdmins.delete(adminEmail);
  }
}
