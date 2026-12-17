"use client";

import { useMemo, useState } from "react";
import {
  formatDateTime,
  getShortId,
  STATUS_LABELS,
  type AdminSectionId,
  type OrderRecord,
} from "@/lib/admin-types";
import {
  ADDON_PRICES_PAISE,
  formatPaiseAsRupees,
  getAddonLabels,
  getPlanLabel,
  normalizePlanId,
  PLAN_PRICES_PAISE,
  resolveOrderAmountPaise,
} from "@/lib/pricing";
import { HorizontalBreakdownBar, RevenueBarChart, type TrendBucket } from "./AdminCharts";

interface AdminRevenueSectionProps {
  scopedOrders: OrderRecord[];
  onOpenOrder: (section: AdminSectionId, opts: { selectedOrderId: string }) => void;
  onOrderUpdated: (updated: OrderRecord) => void;
  onError: (msg: string) => void;
}

export function AdminRevenueSection({
  scopedOrders,
  onOpenOrder,
  onOrderUpdated,
  onError,
}: AdminRevenueSectionProps) {
  const [reconcilingId, setReconcilingId] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const metrics = useMemo(() => {
    let capturedRevenuePaise = 0;
    let standardRevenuePaise = 0;
    let premiumRevenuePaise = 0;
    let linkedinAddonRevenuePaise = 0;
    let coverAddonRevenuePaise = 0;
    let referralDiscountsPaise = 0;
    let paidCount = 0;
    let pendingCount = 0;
    let failedCount = 0;
    let refundedCount = 0;
    let refundedAmountPaise = 0;

    const monthlyMap = new Map<string, { revenue: number; count: number }>();

    for (const o of scopedOrders) {
      const orderPaise = resolveOrderAmountPaise(o);
      if (o.payment_status === "paid") {
        paidCount += 1;
        capturedRevenuePaise += orderPaise;
        referralDiscountsPaise += Number(o.referral_discount_paise ?? 0);

        const planId = normalizePlanId(o.selected_plan);
        const addonLabels = getAddonLabels(o.addons);
        const hasLinkedin = addonLabels.some((l) =>
          l.toLowerCase().includes("linkedin")
        );
        const hasCover = addonLabels.some((l) =>
          l.toLowerCase().includes("cover")
        );

        const planGross = planId ? PLAN_PRICES_PAISE[planId] : 0;
        const linkedinGross = hasLinkedin ? ADDON_PRICES_PAISE.linkedin : 0;
        const coverGross = hasCover ? ADDON_PRICES_PAISE.cover_letter : 0;
        const grossSum = planGross + linkedinGross + coverGross;

        if (grossSum > 0) {
          const planNet = Math.round((planGross * orderPaise) / grossSum);
          const linkedinNet = Math.round(
            (linkedinGross * orderPaise) / grossSum
          );
          const coverNet = orderPaise - planNet - linkedinNet;

          if (planId === "standard") {
            standardRevenuePaise += planNet;
          } else if (planId === "premium") {
            premiumRevenuePaise += planNet;
          }
          linkedinAddonRevenuePaise += linkedinNet;
          coverAddonRevenuePaise += coverNet;
        }

        const monthKey = (o.paid_at ?? o.created_at).slice(0, 7);
        const cur = monthlyMap.get(monthKey) ?? { revenue: 0, count: 0 };
        cur.revenue += orderPaise / 100;
        cur.count += 1;
        monthlyMap.set(monthKey, cur);
      } else if (o.payment_status === "pending") {
        pendingCount += 1;
      } else if (o.payment_status === "failed") {
        failedCount += 1;
      } else if (o.payment_status === "refunded") {
        refundedCount += 1;
        refundedAmountPaise += orderPaise;
      }
    }

    const monthlyBuckets: TrendBucket[] = Array.from(monthlyMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, v]) => ({
        key: month,
        label: month,
        value: Math.round(v.revenue),
        secondaryValue: v.count,
      }));

    const captureRate =
      scopedOrders.length > 0
        ? Math.round((paidCount / scopedOrders.length) * 100)
        : 0;

    const addonsTotalPaise = linkedinAddonRevenuePaise + coverAddonRevenuePaise;

    return {
      capturedRevenuePaise,
      standardRevenuePaise,
      premiumRevenuePaise,
      linkedinAddonRevenuePaise,
      coverAddonRevenuePaise,
      addonsTotalPaise,
      referralDiscountsPaise,
      paidCount,
      pendingCount,
      failedCount,
      refundedCount,
      refundedAmountPaise,
      captureRate,
      monthlyBuckets,
    };
  }, [scopedOrders]);

  const handleSyncRazorpay = async (orderId: string) => {
    setReconcilingId(orderId);
    setStatusNotice(null);
    onError("");
    try {
      const res = await fetch(
        `/api/admin/orders/${encodeURIComponent(orderId)}/reconcile`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        }
      );
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Could not verify payment with Razorpay.");
      }
      if (json.order) onOrderUpdated(json.order);
      setStatusNotice(json.message || "Payment status synced with Razorpay.");
    } catch (err) {
      onError(err instanceof Error ? err.message : "Verification error.");
    } finally {
      setReconcilingId(null);
    }
  };

  return (
    <div className="rh-section-stack">
      <div className="rh-kpi-grid rh-kpi-grid--4">
        <div className="rh-kpi-card">
          <span className="rh-kpi-label">Captured Revenue</span>
          <strong className="rh-kpi-value rh-kpi-value--accent">
            {formatPaiseAsRupees(metrics.capturedRevenuePaise)}
          </strong>
          <span className="rh-kpi-meta">
            {metrics.paidCount} captured payments ({metrics.captureRate}% capture)
            {metrics.referralDiscountsPaise > 0
              ? ` · ${formatPaiseAsRupees(metrics.referralDiscountsPaise)} referral discounts`
              : ""}
          </span>
        </div>

        <div className="rh-kpi-card">
          <span className="rh-kpi-label">Premium vs Standard (Net)</span>
          <strong className="rh-kpi-value rh-kpi-value--primary">
            {formatPaiseAsRupees(metrics.premiumRevenuePaise)}
          </strong>
          <span className="rh-kpi-meta">
            Standard net: {formatPaiseAsRupees(metrics.standardRevenuePaise)}
          </span>
        </div>

        <div className="rh-kpi-card">
          <span className="rh-kpi-label">Add-On Revenue (Net)</span>
          <strong className="rh-kpi-value">
            {formatPaiseAsRupees(metrics.addonsTotalPaise)}
          </strong>
          <span className="rh-kpi-meta">
            LinkedIn {formatPaiseAsRupees(metrics.linkedinAddonRevenuePaise)} · Cover Letter{" "}
            {formatPaiseAsRupees(metrics.coverAddonRevenuePaise)}
          </span>
        </div>

        <div className="rh-kpi-card">
          <span className="rh-kpi-label">Refunds &amp; Failed</span>
          <strong className="rh-kpi-value rh-kpi-value--warning">
            {formatPaiseAsRupees(metrics.refundedAmountPaise)}
          </strong>
          <span className="rh-kpi-meta">
            {metrics.refundedCount} refunded (excluded) · {metrics.failedCount} failed
          </span>
        </div>
      </div>

      <div className="rh-two-col">
        <div className="rh-card">
          <div className="rh-card__head">
            <div>
              <h2>Monthly Captured Revenue</h2>
              <p className="rh-muted">Grouped by payment month (paid orders)</p>
            </div>
          </div>
          <RevenueBarChart
            data={metrics.monthlyBuckets}
            emptyLabel="No captured payments inside the active date filter."
          />
        </div>

        <div className="rh-card">
          <div className="rh-card__head">
            <div>
              <h2>Revenue Mix &amp; Payment Outcomes</h2>
              <p className="rh-muted">Plans, add-ons, and Razorpay states</p>
            </div>
          </div>
          <HorizontalBreakdownBar
            items={[
              {
                label: "Student Premium Net (₹699 base)",
                valueText: formatPaiseAsRupees(metrics.premiumRevenuePaise),
                ratio:
                  metrics.capturedRevenuePaise > 0
                    ? metrics.premiumRevenuePaise / metrics.capturedRevenuePaise
                    : 0,
                tone: "navy",
              },
              {
                label: "Student Standard Net (₹249 base)",
                valueText: formatPaiseAsRupees(metrics.standardRevenuePaise),
                ratio:
                  metrics.capturedRevenuePaise > 0
                    ? metrics.standardRevenuePaise / metrics.capturedRevenuePaise
                    : 0,
                tone: "teal",
              },
              {
                label: "LinkedIn & Cover Letter Add-ons Net (₹99 base)",
                valueText: formatPaiseAsRupees(metrics.addonsTotalPaise),
                ratio:
                  metrics.capturedRevenuePaise > 0
                    ? metrics.addonsTotalPaise / metrics.capturedRevenuePaise
                    : 0,
                tone: "amber",
              },
              {
                label: "Payment Checkout Outcomes (Captured vs Pending/Failed)",
                valueText: `${metrics.paidCount} paid / ${metrics.pendingCount} pending / ${metrics.failedCount} failed`,
                ratio:
                  scopedOrders.length > 0
                    ? metrics.paidCount / scopedOrders.length
                    : 0,
                tone: "teal",
              },
            ]}
          />
        </div>
      </div>

      {statusNotice && (
        <div className="rh-inline-success" role="status">
          {statusNotice}
        </div>
      )}

      <div className="rh-card rh-table-card">
        <div className="rh-card__head">
          <div>
            <h2>Payment &amp; Razorpay Reference Ledger</h2>
            <p className="rh-muted">
              Server-verified payment records and pending checkout reconciliation
            </p>
          </div>
        </div>

        {scopedOrders.length === 0 ? (
          <div className="rh-empty-state">
            <p className="rh-muted">No payment records in this period.</p>
          </div>
        ) : (
          <div className="rh-table-scroll">
            <table className="rh-table">
              <thead>
                <tr>
                  <th>Order</th>
                  <th>Customer</th>
                  <th>Plan &amp; Add-ons</th>
                  <th>Amount</th>
                  <th>Status</th>
                  <th>Razorpay Reference</th>
                  <th>Paid Timestamp</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {scopedOrders.map((o) => (
                  <tr key={o.id}>
                    <td>
                      <button
                        type="button"
                        className="rh-table-link-btn rh-mono"
                        onClick={() =>
                          onOpenOrder("orders", { selectedOrderId: o.id })
                        }
                      >
                        #{getShortId(o.id)}
                      </button>
                    </td>
                    <td>
                      <div className="rh-table-person">
                        <strong>{o.full_name}</strong>
                        <span>{o.email}</span>
                      </div>
                    </td>
                    <td>
                      {getPlanLabel(o.selected_plan)}
                      {getAddonLabels(o.addons).length > 0
                        ? ` + ${getAddonLabels(o.addons).join(", ")}`
                        : ""}
                    </td>
                    <td className="rh-mono">
                      <strong>
                        {formatPaiseAsRupees(resolveOrderAmountPaise(o))}
                      </strong>
                    </td>
                    <td>
                      <span
                        className={`status-pill status-pill--${o.payment_status}`}
                      >
                        {STATUS_LABELS[o.payment_status] ?? o.payment_status}
                      </span>
                    </td>
                    <td className="rh-mono">
                      {o.payment_reference ?? "No ref yet"}
                    </td>
                    <td className="rh-muted rh-nowrap">
                      {formatDateTime(o.paid_at)}
                    </td>
                    <td>
                      {o.payment_status !== "paid" &&
                      o.payment_reference?.includes("order_") ? (
                        <button
                          type="button"
                          className="btn btn--secondary btn--sm"
                          disabled={reconcilingId === o.id}
                          onClick={() => handleSyncRazorpay(o.id)}
                        >
                          {reconcilingId === o.id ? "Checking..." : "Sync Razorpay"}
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="rh-text-btn"
                          onClick={() =>
                            onOpenOrder("orders", { selectedOrderId: o.id })
                          }
                        >
                          Inspect
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
