import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { resolveOrderAmountPaise } from "@/lib/pricing";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import {
  getRazorpayClient,
  getRazorpayConfig,
  getRazorpayDiagnostics,
  RazorpayConfigError,
} from "@/lib/razorpay";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export const runtime = "nodejs";

const createOrderSchema = z.object({
  orderId: z.string().uuid("Invalid ResumeHelp order ID.").optional(),
  amount: z.number().int("Amount must be in whole paise.").optional(),
  currency: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{3}$/, "Currency must be a valid 3-letter ISO code.")
    .default("INR"),
  receipt: z.string().trim().min(1).max(40).optional(),
});

interface RazorpayApiErrorDetails {
  statusCode: number | null;
  code: string | null;
  description: string | null;
}

function getRazorpayErrorDetails(err: unknown): RazorpayApiErrorDetails {
  if (!err || typeof err !== "object") {
    return { statusCode: null, code: null, description: null };
  }
  const record = err as {
    statusCode?: unknown;
    error?: { code?: unknown; description?: unknown };
  };
  return {
    statusCode: typeof record.statusCode === "number" ? record.statusCode : null,
    code: typeof record.error?.code === "string" ? record.error.code : null,
    description:
      typeof record.error?.description === "string"
        ? record.error.description
        : null,
  };
}

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const limitResult = checkRateLimit(
    `razorpay-create-order:${ip}`,
    15,
    10 * 60 * 1000
  );
  if (!limitResult.allowed) {
    return NextResponse.json(
      { error: "Too many payment requests. Please wait a few minutes and try again." },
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
      { error: "Invalid request payload." },
      { status: 400 }
    );
  }

  const parsed = createOrderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid order parameters." },
      { status: 400 }
    );
  }

  const { orderId, currency } = parsed.data;
  let finalAmountPaise = parsed.data.amount ?? 0;
  let finalReceipt =
    parsed.data.receipt ?? `rh_${crypto.randomUUID().replace(/-/g, "").slice(0, 32)}`;

  try {
    const supabaseAdmin = orderId ? getSupabaseAdmin() : null;

    if (orderId && supabaseAdmin) {
      if (currency !== "INR") {
        return NextResponse.json(
          { error: "Only INR currency is supported for ResumeHelp orders." },
          { status: 400 }
        );
      }

      let dbOrder: {
        id: string;
        selected_plan: string;
        addons: unknown;
        payment_status: string;
        final_amount_paise?: number | null;
      } | null = null;

      const { data: extOrder, error: extErr } = await supabaseAdmin
        .from("resume_orders")
        .select(
          "id, selected_plan, addons, payment_status, final_amount_paise"
        )
        .eq("id", orderId)
        .single();

      if (
        extErr &&
        (extErr.code === "42703" ||
          extErr.code === "PGRST204" ||
          /column .* does not exist|could not find the .* column/i.test(
            extErr.message ?? ""
          ))
      ) {
        const { data: legacyOrder, error: legacyErr } = await supabaseAdmin
          .from("resume_orders")
          .select("id, selected_plan, addons, payment_status")
          .eq("id", orderId)
          .single();

        if (legacyErr || !legacyOrder) {
          return NextResponse.json(
            { error: "Order record not found." },
            { status: 404 }
          );
        }
        dbOrder = legacyOrder;
      } else if (extErr || !extOrder) {
        return NextResponse.json(
          { error: "Order record not found." },
          { status: 404 }
        );
      } else {
        dbOrder = extOrder;
      }

      if (dbOrder.payment_status === "paid") {
        return NextResponse.json(
          { error: "This order has already been paid." },
          { status: 409 }
        );
      }

      if (dbOrder.payment_status === "refunded") {
        return NextResponse.json(
          { error: "This order has been refunded." },
          { status: 409 }
        );
      }

      const authoritativePaise = resolveOrderAmountPaise(dbOrder);

      if (
        parsed.data.amount !== undefined &&
        parsed.data.amount !== authoritativePaise
      ) {
        return NextResponse.json(
          { error: "Order amount mismatch. Please refresh and try again." },
          { status: 400 }
        );
      }

      finalAmountPaise = authoritativePaise;
      finalReceipt = `rh_${orderId.replace(/-/g, "").slice(0, 32)}`;
    }

    if (!Number.isInteger(finalAmountPaise) || finalAmountPaise < 100) {
      return NextResponse.json(
        { error: "Amount must be at least 100 paise (₹1)." },
        { status: 400 }
      );
    }

    const razorpay = getRazorpayClient();
    const rzpOrder = await razorpay.orders.create({
      amount: finalAmountPaise,
      currency,
      receipt: finalReceipt,
      notes: orderId ? { resumehelp_order_id: orderId } : undefined,
    });

    if (orderId && supabaseAdmin) {
      const { error: refErr } = await supabaseAdmin
        .from("resume_orders")
        .update({ payment_reference: rzpOrder.id })
        .eq("id", orderId)
        .eq("payment_status", "pending");
      if (refErr) {
        console.error("Could not store Razorpay order reference:", refErr);
      }
    }

    const { keyId } = getRazorpayConfig();

    return NextResponse.json(
      {
        order_id: rzpOrder.id,
        amount: Number(rzpOrder.amount),
        currency: rzpOrder.currency,
        key_id: keyId,
      },
      { status: 200 }
    );
  } catch (err) {
    const diagnostics = getRazorpayDiagnostics();

    if (err instanceof RazorpayConfigError) {
      console.error("Razorpay configuration missing:", diagnostics);
      return NextResponse.json({ error: err.message }, { status: 401 });
    }

    const rzpErr = getRazorpayErrorDetails(err);
    if (rzpErr.statusCode === 401) {
      console.error("Razorpay authentication failed:", {
        ...diagnostics,
        httpStatusCode: rzpErr.statusCode,
        razorpayErrorCode: rzpErr.code,
        razorpayErrorDescription: rzpErr.description,
      });
      return NextResponse.json(
        { error: "Payment gateway authentication failed." },
        { status: 401 }
      );
    }

    console.error("Razorpay create-order error:", {
      ...diagnostics,
      httpStatusCode: rzpErr.statusCode,
      razorpayErrorCode: rzpErr.code,
      razorpayErrorDescription: rzpErr.description,
    });
    return NextResponse.json(
      { error: "Could not initialize online payment. Please try again." },
      { status: 500 }
    );
  }
}
