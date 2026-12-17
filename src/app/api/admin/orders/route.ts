import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { resolveOrderAmountPaise } from "@/lib/pricing";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export async function GET(request: Request) {
  const session = await getAdminSession();
  if (!session.authorized) {
    const status = session.reason === "forbidden" ? 403 : 401;
    return NextResponse.json({ error: "Unauthorized" }, { status });
  }

  const { searchParams } = new URL(request.url);
  const search = searchParams.get("search")?.trim().toLowerCase() ?? "";
  const paymentStatus = searchParams.get("payment_status")?.trim() ?? "";
  const orderStatus = searchParams.get("order_status")?.trim() ?? "";

  try {
    const supabaseAdmin = getSupabaseAdmin();
    let query = supabaseAdmin
      .from("resume_orders")
      .select("*")
      .order("created_at", { ascending: false });

    if (paymentStatus && paymentStatus !== "all") {
      query = query.eq("payment_status", paymentStatus);
    }
    if (orderStatus && orderStatus !== "all") {
      query = query.eq("order_status", orderStatus);
    }

    const { data, error } = await query;
    if (error) {
      console.error("Admin orders fetch error:", error);
      return NextResponse.json(
        { error: "Failed to load orders." },
        { status: 500 }
      );
    }

    const orders = (data ?? [])
      .map((row) => ({
        ...row,
        total_amount: resolveOrderAmountPaise(row) / 100,
      }))
      .filter((row) => {
        if (!search) return true;
        return (
          String(row.id ?? "").toLowerCase().includes(search) ||
          String(row.full_name ?? "").toLowerCase().includes(search) ||
          String(row.email ?? "").toLowerCase().includes(search) ||
          String(row.whatsapp_number ?? "").toLowerCase().includes(search) ||
          String(row.payment_reference ?? "").toLowerCase().includes(search) ||
          String(row.referral_code ?? "").toLowerCase().includes(search)
        );
      });

    return NextResponse.json({ orders });
  } catch (err) {
    console.error("Admin orders error:", err);
    return NextResponse.json(
      { error: "Failed to load orders." },
      { status: 500 }
    );
  }
}
