"use client";

import { useMemo, useState } from "react";
import {
  formatDateTime,
  getShortId,
  STATUS_LABELS,
  type AdminSectionId,
  type OrderRecord,
} from "@/lib/admin-types";
import { ADDONS, formatRupees, getAddonLabels, getPlanLabel, normalizePlanId, PLANS } from "@/lib/pricing";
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
    let capturedRevenue = 0;
    let standardRevenue = 0;
    let premiumRevenue = 0;
    let linkedinAddonRevenue = 0;
    let coverAddonRevenue = 0;
    let paidCount = 0;
    let pendingCount = 0;
    let failedCount = 0;
    let refundedCount = 0;
    let refundedAmount = 0;

    const monthlyMap = new Map<string, { revenue: number; count: number }>();

    for (const o of scopedOrders) {
      if (o.payment_status === "paid") {
        paidCount += 1;
        capturedRevenue += o.total_amount;

        const planId = normalizePlanId(o.selected_plan);
        if (planId === "standard") {
          standardRevenue += PLANS.standard.price;
        } else if (planId === "premium") {
          premiumRevenue += PLANS.premium.price;
        }

        const addonLabels = getAddonLabels(o.addons);
        for (const label of addonLabels) {
          if (label === ADDONS.linkedin.name) {
            linkedinAddonRevenue += ADDONS.linkedin.price;
          } else if (label === ADDONS.cover_letter.name) {
            coverAddonRevenue += ADDONS.cover_letter.price;
          }
        }

        const monthKey = (o.paid_at ?? o.created_at).slice(0, 7);
        const cur = monthlyMap.get(monthKey) ?? { revenue: 0, count: 0 };
        cur.revenue += o.total_amount;
        cur.count += 1;
        monthlyMap.set(monthKey, cur);
      } else if (o.payment_status === "pending") {
        pendingCount += 1;
      } else if (o.payment_status === "failed") {
        failedCount += 1;
      } else if (o.payment_status === "refunded") {
        refundedCount += 1;
        refundedAmount += o.total_amount;
      }
    }

    const monthlyBuckets: TrendBucket[] = Array.from(monthlyMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, v]) => ({
        key: month,
        label: month,
        value: v.revenue,
        secondaryValue: v.count,
      }));

    const captureRate =
      scopedOrders.length > 0
        ? Math.round((paidCount / scopedOrders.length) * 100)
        : 0;

    const addonsTotal = linkedinAddonRevenue + coverAddonRevenue;

    return {
      capturedRevenue,
      standardRevenue,
      premiumRevenue,
      linkedinAddonRevenue,
      coverAddonRevenue,
      addonsTotal,
      paidCount,
      pendingCount,
      failedCount,
      refundedCount,
      refundedAmount,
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
            {formatRupees(metrics.capturedRevenue)}
          </strong>
          <span className="rh-kpi-meta">
            {metrics.paidCount} captured payments ({metrics.captureRate}% capture)
          </span>
        </div>

        <div className="rh-kpi-card">
          <span className="rh-kpi-label">Premium vs Standard</span>
          <strong className="rh-kpi-value rh-kpi-value--primary">
            {formatRupees(metrics.premiumRevenue)}
          </strong>
          <span className="rh-kpi-meta">
            Standard base: {formatRupees(metrics.standardRevenue)}
          </span>
        </div>

        <div className="rh-kpi-card">
          <span className="rh-kpi-label">Add-On Revenue</span>
          <strong className="rh-kpi-value">
            {formatRupees(metrics.addonsTotal)}
          </strong>
          <span className="rh-kpi-meta">
            LinkedIn {formatRupees(metrics.linkedinAddonRevenue)} · Cover Letter{" "}
            {formatRupees(metrics.coverAddonRevenue)}
          </span>
        </div>

        <div className="rh-kpi-card">
          <span className="rh-kpi-label">Refunds &amp; Failed</span>
          <strong className="rh-kpi-value rh-kpi-value--warning">
            {formatRupees(metrics.refundedAmount)}
          </strong>
          <span className="rh-kpi-meta">
            {metrics.refundedCount} refunded · {metrics.failedCount} failed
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
                label: "Student Premium Base (₹699)",
                valueText: formatRupees(metrics.premiumRevenue),
                ratio:
                  metrics.capturedRevenue > 0
                    ? metrics.premiumRevenue / metrics.capturedRevenue
                    : 0,
                tone: "navy",
              },
              {
                label: "Student Standard Base (₹249)",
                valueText: formatRupees(metrics.standardRevenue),
                ratio:
                  metrics.capturedRevenue > 0
                    ? metrics.standardRevenue / metrics.capturedRevenue
                    : 0,
                tone: "teal",
              },
              {
                label: "LinkedIn & Cover Letter Add-ons (₹99 each)",
                valueText: formatRupees(metrics.addonsTotal),
                ratio:
                  metrics.capturedRevenue > 0
                    ? metrics.addonsTotal / metrics.capturedRevenue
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
                      <strong>{formatRupees(o.total_amount)}</strong>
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
