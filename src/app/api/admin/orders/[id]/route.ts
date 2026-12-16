import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { calculateOrderTotal } from "@/lib/pricing";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { adminUpdateOrderSchema } from "@/lib/validation";

export async function PATCH(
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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
  }

  const parsed = adminUpdateOrderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid update values." },
      { status: 400 }
    );
  }

  try {
    const supabaseAdmin = getSupabaseAdmin();
    const { data: existingOrder, error: existingError } = await supabaseAdmin
      .from("resume_orders")
      .select("payment_status, paid_at")
      .eq("id", id)
      .single();

    if (existingError || !existingOrder) {
      return NextResponse.json({ error: "Order not found." }, { status: 404 });
    }

    const updates: Record<string, unknown> = {};
    if (parsed.data.payment_status !== undefined) {
      if (
        parsed.data.payment_status === "paid" &&
        existingOrder.payment_status !== "paid"
      ) {
        return NextResponse.json(
          {
            error:
              "Payment capture cannot be marked manually from the frontend. Use 'Verify with Razorpay' to confirm server-side capture.",
          },
          { status: 403 }
        );
      }

      if (
        parsed.data.payment_status === "refunded" &&
        existingOrder.payment_status !== "paid" &&
        existingOrder.payment_status !== "refunded"
      ) {
        return NextResponse.json(
          {
            error: "Only a paid order can be marked as refunded.",
          },
          { status: 400 }
        );
      }

      updates.payment_status = parsed.data.payment_status;
      if (parsed.data.payment_status === "paid") {
        updates.paid_at = existingOrder.paid_at ?? new Date().toISOString();
      } else if (parsed.data.payment_status !== "refunded") {
        updates.paid_at = null;
      }
    }
    if (parsed.data.order_status !== undefined) {
      updates.order_status = parsed.data.order_status;
    }
    if (parsed.data.payment_reference !== undefined) {
      updates.payment_reference = parsed.data.payment_reference || null;
    }
    if (parsed.data.admin_notes !== undefined) {
      updates.admin_notes = parsed.data.admin_notes || null;
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json({ error: "No fields to update." }, { status: 400 });
    }

    const { data, error } = await supabaseAdmin
      .from("resume_orders")
      .update(updates)
      .eq("id", id)
      .select("*")
      .single();

    if (error || !data) {
      console.error("Failed to update order:", error);
      return NextResponse.json(
        { error: "Failed to update order." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      order: {
        ...data,
        total_amount: calculateOrderTotal(data.selected_plan, data.addons),
      },
    });
  } catch (err) {
    console.error("Order update error:", err);
    return NextResponse.json(
      { error: "Failed to update order." },
      { status: 500 }
    );
  }
}
