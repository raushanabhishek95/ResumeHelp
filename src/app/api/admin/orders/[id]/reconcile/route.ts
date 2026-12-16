import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { calculateOrderTotal } from "@/lib/pricing";
import { getRazorpayClient, RazorpayConfigError } from "@/lib/razorpay";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { adminReconcileOrderSchema } from "@/lib/validation";

export const runtime = "nodejs";

function extractRazorpayOrderId(ref: string | null | undefined): string | null {
  if (!ref) return null;
  const match = ref.match(/\border_[A-Za-z0-9]+\b/);
  return match ? match[0] : null;
}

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
    return NextResponse.json({ error: "Missing order ID." }, { status: 400 });
  }

  let rawBody: unknown = {};
  try {
    const text = await request.text();
    if (text.trim()) {
      rawBody = JSON.parse(text);
    }
  } catch {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
  }

  const parsed = adminReconcileOrderSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid reconciliation input." },
      { status: 400 }
    );
  }

  try {
    const supabaseAdmin = getSupabaseAdmin();
    const { data: order, error: fetchError } = await supabaseAdmin
      .from("resume_orders")
      .select("*")
      .eq("id", id)
      .single();

    if (fetchError || !order) {
      return NextResponse.json({ error: "Order not found." }, { status: 404 });
    }

    const expectedPaise =
      calculateOrderTotal(order.selected_plan, order.addons) * 100;
    const storedRzpOrderId = extractRazorpayOrderId(order.payment_reference);
    const manualPaymentId = parsed.data.razorpay_payment_id;

    if (!storedRzpOrderId && !manualPaymentId) {
      return NextResponse.json(
        {
          error:
            "No Razorpay Order ID is linked yet. Enter a Razorpay Payment ID (pay_...) to verify directly with Razorpay.",
        },
        { status: 400 }
      );
    }

    const razorpay = getRazorpayClient();

    interface RzpPaymentLite {
      id: string;
      order_id?: string | null;
      amount: number | string;
      currency: string;
      status: string;
      method?: string;
      created_at?: number;
      amount_refunded?: number;
    }

    let matchedPayment: RzpPaymentLite | null = null;

    if (manualPaymentId) {
      const payment = (await razorpay.payments.fetch(
        manualPaymentId
      )) as unknown as RzpPaymentLite;
      if (
        storedRzpOrderId &&
        payment.order_id &&
        payment.order_id !== storedRzpOrderId
      ) {
        return NextResponse.json(
          {
            error:
              "This Razorpay Payment ID belongs to a different Razorpay order.",
          },
          { status: 400 }
        );
      }
      matchedPayment = payment;
    } else if (storedRzpOrderId) {
      const paymentsResp = (await razorpay.orders.fetchPayments(
        storedRzpOrderId
      )) as unknown as { items?: RzpPaymentLite[] };
      const items = Array.isArray(paymentsResp?.items) ? paymentsResp.items : [];
      matchedPayment =
        items.find((p) => p.status === "captured") ??
        items.find((p) => p.status === "refunded") ??
        items.find((p) => p.status === "failed") ??
        items[0] ??
        null;
    }

    if (!matchedPayment) {
      return NextResponse.json(
        {
          synced: false,
          message:
            "No payment attempt was found on Razorpay for this order yet.",
          order: {
            ...order,
            total_amount: calculateOrderTotal(order.selected_plan, order.addons),
          },
        },
        { status: 200 }
      );
    }

    const paymentAmount = Number(matchedPayment.amount);
    if (
      paymentAmount !== expectedPaise ||
      String(matchedPayment.currency).toUpperCase() !== "INR"
    ) {
      return NextResponse.json(
        {
          error: `Razorpay payment amount (${paymentAmount} ${matchedPayment.currency}) does not match expected ₹${expectedPaise / 100}.`,
        },
        { status: 400 }
      );
    }

    const resolvedOrderId = matchedPayment.order_id || storedRzpOrderId;
    const referenceText = resolvedOrderId
      ? `${matchedPayment.id} (${resolvedOrderId})`
      : matchedPayment.id;

    let nextPaymentStatus = order.payment_status;
    let nextPaidAt = order.paid_at;
    let syncMessage = `Razorpay status: ${matchedPayment.status}`;

    if (matchedPayment.status === "captured") {
      nextPaymentStatus = "paid";
      nextPaidAt =
        order.paid_at ??
        (matchedPayment.created_at
          ? new Date(matchedPayment.created_at * 1000).toISOString()
          : new Date().toISOString());
      syncMessage = `Verified captured payment via Razorpay (${matchedPayment.method ?? "online"}).`;
    } else if (matchedPayment.status === "refunded") {
      nextPaymentStatus = "refunded";
      syncMessage = "Synced refunded status from Razorpay.";
    } else if (
      matchedPayment.status === "failed" &&
      order.payment_status !== "paid"
    ) {
      nextPaymentStatus = "failed";
      nextPaidAt = null;
      syncMessage = "Latest Razorpay attempt failed.";
    }

    const { data: updated, error: updateError } = await supabaseAdmin
      .from("resume_orders")
      .update({
        payment_status: nextPaymentStatus,
        payment_reference: referenceText,
        paid_at: nextPaidAt,
      })
      .eq("id", id)
      .select("*")
      .single();

    if (updateError || !updated) {
      return NextResponse.json(
        { error: "Verified with Razorpay, but failed to update database." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      synced: true,
      message: syncMessage,
      razorpayMethod: matchedPayment.method ?? null,
      order: {
        ...updated,
        total_amount: calculateOrderTotal(updated.selected_plan, updated.addons),
      },
    });
  } catch (err) {
    if (err instanceof RazorpayConfigError) {
      return NextResponse.json({ error: err.message }, { status: 500 });
    }
    console.error("Razorpay reconciliation error:", err);
    return NextResponse.json(
      { error: "Could not reach Razorpay to verify this payment." },
      { status: 502 }
    );
  }
}
