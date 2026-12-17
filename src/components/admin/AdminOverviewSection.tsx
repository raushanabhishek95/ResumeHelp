"use client";

import { useMemo } from "react";
import {
  formatCompactDate,
  getShortId,
  isOrderSlaUrgent,
  parseAiCheckNotes,
  STATUS_LABELS,
  type ActivityEvent,
  type AdminSectionId,
  type CustomerProfile,
  type DateRangePreset,
  type FreeCheckRecord,
  type OrderRecord,
} from "@/lib/admin-types";
import {
  formatPaiseAsRupees,
  formatRupees,
  getPlanLabel,
  normalizePlanId,
  resolveOrderAmountPaise,
} from "@/lib/pricing";
import {
  DualVolumeChart,
  HorizontalBreakdownBar,
  RevenueBarChart,
  type TrendBucket,
} from "./AdminCharts";

function getIstDayKey(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

function formatDayShort(dayKey: string): string {
  const [y, m, d] = dayKey.split("-").map(Number);
  if (!y || !m || !d) return dayKey;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

interface AdminOverviewSectionProps {
  orders: OrderRecord[];
  scopedOrders: OrderRecord[];
  scopedChecks: FreeCheckRecord[];
  customers: CustomerProfile[];
  datePreset: DateRangePreset;
  onNavigate: (section: AdminSectionId, opts?: { orderFilter?: string; selectedOrderId?: string; selectedCheckId?: string }) => void;
}

export function AdminOverviewSection({
  orders,
  scopedOrders,
  scopedChecks,
  customers,
  datePreset,
  onNavigate,
}: AdminOverviewSectionProps) {
  const metrics = useMemo(() => {
    let capturedRevenuePaise = 0;
    let paidOrders = 0;
    let pendingOrders = 0;
    let pendingWorkCount = 0;
    let completedOrders = 0;
    let closedOrders = 0;
    let urgentSlaCount = 0;
    let premiumCallPendingCount = 0;

    for (const o of scopedOrders) {
      if (o.payment_status === "paid") {
        paidOrders += 1;
        capturedRevenuePaise += resolveOrderAmountPaise(o);
      }
      if (o.payment_status === "pending" && o.order_status !== "cancelled") {
        pendingOrders += 1;
      }
      if (o.order_status === "completed") {
        completedOrders += 1;
      }
      if (
        o.order_status === "cancelled" ||
        o.payment_status === "refunded" ||
        o.payment_status === "failed"
      ) {
        closedOrders += 1;
      }
    }

    // Operational queues across all orders (founder must see active SLA risks even if placed earlier)
    for (const o of orders) {
      if (
        o.payment_status === "paid" &&
        (o.order_status === "new" || o.order_status === "in_progress")
      ) {
        pendingWorkCount += 1;
        if (normalizePlanId(o.selected_plan) === "premium" && o.order_status === "new") {
          premiumCallPendingCount += 1;
        }
      }
      if (isOrderSlaUrgent(o)) {
        urgentSlaCount += 1;
      }
    }

    let scoreSum = 0;
    let scoreCount = 0;
    for (const c of scopedChecks) {
      const parsed = parseAiCheckNotes(c.admin_notes);
      if (parsed.score !== null) {
        scoreSum += parsed.score;
        scoreCount += 1;
      }
    }

    const scopedCustomerEmails = new Set<string>();
    for (const o of scopedOrders) {
      scopedCustomerEmails.add(o.email.trim().toLowerCase());
    }
    for (const c of scopedChecks) {
      scopedCustomerEmails.add(c.email.trim().toLowerCase());
    }

    const avgOrderValuePaise =
      paidOrders > 0 ? Math.round(capturedRevenuePaise / paidOrders) : 0;
    const avgAiScore = scoreCount > 0 ? Math.round(scoreSum / scoreCount) : null;

    return {
      capturedRevenuePaise,
      paidOrders,
      totalOrders: scopedOrders.length,
      pendingOrders,
      pendingWorkCount,
      completedOrders,
      closedOrders,
      urgentSlaCount,
      premiumCallPendingCount,
      uniqueCustomersInWindow: scopedCustomerEmails.size,
      totalCustomersAllTime: customers.length,
      totalChecksInWindow: scopedChecks.length,
      avgOrderValuePaise,
      avgAiScore,
    };
  }, [orders, scopedOrders, scopedChecks, customers.length]);

  const { revenueBuckets, volumeBuckets } = useMemo(() => {
    const revMap = new Map<string, { rev: number; paidCount: number }>();
    const volMap = new Map<string, { free: number; orders: number }>();

    const daysCount =
      datePreset === "7d" ? 7 : datePreset === "30d" ? 14 : datePreset === "90d" ? 12 : 10;

    if (datePreset === "7d" || datePreset === "30d") {
      const spanDays = datePreset === "7d" ? 7 : 30;
      const now = Date.now();
      for (let i = spanDays - 1; i >= 0; i--) {
        const dt = new Date(now - i * 24 * 60 * 60 * 1000);
        const key = getIstDayKey(dt.toISOString());
        revMap.set(key, { rev: 0, paidCount: 0 });
        volMap.set(key, { free: 0, orders: 0 });
      }
      for (const o of scopedOrders) {
        const key = getIstDayKey(o.created_at);
        const curVol = volMap.get(key) ?? { free: 0, orders: 0 };
        curVol.orders += 1;
        volMap.set(key, curVol);

        if (o.payment_status === "paid") {
          const payKey = getIstDayKey(o.paid_at ?? o.created_at);
          const curRev = revMap.get(payKey) ?? { rev: 0, paidCount: 0 };
          curRev.rev += o.total_amount;
          curRev.paidCount += 1;
          revMap.set(payKey, curRev);
        }
      }
      for (const c of scopedChecks) {
        const key = getIstDayKey(c.created_at);
        const curVol = volMap.get(key) ?? { free: 0, orders: 0 };
        curVol.free += 1;
        volMap.set(key, curVol);
      }
    } else {
      const monthSet = new Set<string>();
      for (const o of scopedOrders) {
        monthSet.add(o.created_at.slice(0, 7));
      }
      for (const c of scopedChecks) {
        monthSet.add(c.created_at.slice(0, 7));
      }
      const months = Array.from(monthSet).sort().slice(-daysCount);
      for (const m of months) {
        revMap.set(m, { rev: 0, paidCount: 0 });
        volMap.set(m, { free: 0, orders: 0 });
      }
      for (const o of scopedOrders) {
        const m = (o.paid_at ?? o.created_at).slice(0, 7);
        if (o.payment_status === "paid" && revMap.has(m)) {
          const cur = revMap.get(m)!;
          cur.rev += o.total_amount;
          cur.paidCount += 1;
        }
        const cm = o.created_at.slice(0, 7);
        if (volMap.has(cm)) {
          volMap.get(cm)!.orders += 1;
        }
      }
      for (const c of scopedChecks) {
        const cm = c.created_at.slice(0, 7);
        if (volMap.has(cm)) {
          volMap.get(cm)!.free += 1;
        }
      }
    }

    const revBuckets: TrendBucket[] = Array.from(revMap.entries()).map(([k, v]) => ({
      key: k,
      label: k.length === 7 ? k : formatDayShort(k),
      value: v.rev,
      secondaryValue: v.paidCount,
    }));

    const volBuckets: TrendBucket[] = Array.from(volMap.entries()).map(([k, v]) => ({
      key: k,
      label: k.length === 7 ? k : formatDayShort(k),
      value: v.free,
      secondaryValue: v.orders,
    }));

    return { revenueBuckets: revBuckets, volumeBuckets: volBuckets };
  }, [scopedOrders, scopedChecks, datePreset]);

  const recentActivity = useMemo(() => {
    const events: ActivityEvent[] = [];

    for (const o of orders.slice(0, 20)) {
      const shortId = getShortId(o.id);
      if (o.payment_status === "paid") {
        events.push({
          id: `order-${o.id}`,
          timestamp: o.paid_at ?? o.created_at,
          kind: "paid_order",
          title: `${o.full_name} paid ${formatRupees(o.total_amount)}`,
          subtitle: `#${shortId} · ${getPlanLabel(o.selected_plan)} · ${o.target_job_role}`,
          badgeText: STATUS_LABELS[o.order_status] ?? o.order_status,
          badgeVariant: o.order_status,
          targetSection: "orders",
          targetId: o.id,
        });
      } else if (o.payment_status === "failed" || o.payment_status === "refunded") {
        events.push({
          id: `order-${o.id}`,
          timestamp: o.created_at,
          kind: "refunded_or_failed",
          title: `${o.full_name} (${STATUS_LABELS[o.payment_status] ?? o.payment_status})`,
          subtitle: `#${shortId} · ${getPlanLabel(o.selected_plan)}`,
          badgeText: STATUS_LABELS[o.payment_status] ?? o.payment_status,
          badgeVariant: o.payment_status,
          targetSection: "orders",
          targetId: o.id,
        });
      } else {
        events.push({
          id: `order-${o.id}`,
          timestamp: o.created_at,
          kind: "new_order",
          title: `${o.full_name} started ${getPlanLabel(o.selected_plan)}`,
          subtitle: `#${shortId} · Awaiting checkout (${formatRupees(o.total_amount)})`,
          badgeText: "Pending Pay",
          badgeVariant: "pending",
          targetSection: "orders",
          targetId: o.id,
        });
      }
    }

    for (const c of scopedChecks.slice(0, 15)) {
      const meta = parseAiCheckNotes(c.admin_notes);
      events.push({
        id: `check-${c.id}`,
        timestamp: c.created_at,
        kind: "free_check",
        title: `${c.full_name} ran Free AI Resume Check`,
        subtitle: `${c.target_job_role}${meta.score !== null ? ` · AI Score ${meta.score}/100` : ""}`,
        badgeText: meta.score !== null ? `${meta.score}/100` : "Free Check",
        badgeVariant: "new",
        targetSection: "free-checks",
        targetId: c.id,
      });
    }

    events.sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );
    return events.slice(0, 8);
  }, [orders, scopedChecks]);

  const urgentOrders = useMemo(
    () =>
      orders.filter(
        (o) =>
          o.payment_status === "paid" &&
          (o.order_status === "new" || o.order_status === "in_progress")
      ),
    [orders]
  );

  return (
    <div className="rh-section-stack">
      {/* Attention Banner when active paid work or SLA risk exists */}
      {(metrics.urgentSlaCount > 0 || metrics.premiumCallPendingCount > 0) && (
        <div className="rh-alert-strip">
          <div>
            <strong>Founder Action Needed:</strong>{" "}
            {metrics.urgentSlaCount > 0 && (
              <span>
                {metrics.urgentSlaCount} paid{" "}
                {metrics.urgentSlaCount === 1 ? "order has" : "orders have"} been
                waiting 48h+ toward your 3-day SLA.{" "}
              </span>
            )}
            {metrics.premiumCallPendingCount > 0 && (
              <span>
                {metrics.premiumCallPendingCount} Student Premium{" "}
                {metrics.premiumCallPendingCount === 1 ? "order needs" : "orders need"}{" "}
                a WhatsApp/Meet call slot.
              </span>
            )}
          </div>
          <button
            type="button"
            className="btn btn--primary btn--sm"
            onClick={() =>
              onNavigate("orders", { orderFilter: "ready_to_work" })
            }
          >
            Open Active Queue
          </button>
        </div>
      )}

      {/* 6 Executive KPI Cards */}
      <div className="rh-kpi-grid">
        <button
          type="button"
          className="rh-kpi-card"
          onClick={() => onNavigate("revenue")}
        >
          <span className="rh-kpi-label">Captured Revenue</span>
          <strong className="rh-kpi-value rh-kpi-value--accent">
            {formatPaiseAsRupees(metrics.capturedRevenuePaise)}
          </strong>
          <span className="rh-kpi-meta">
            {metrics.paidOrders} paid · Avg {formatPaiseAsRupees(metrics.avgOrderValuePaise)}
          </span>
        </button>

        <button
          type="button"
          className="rh-kpi-card"
          onClick={() => onNavigate("orders", { orderFilter: "all" })}
        >
          <span className="rh-kpi-label">Total Orders</span>
          <strong className="rh-kpi-value">{metrics.totalOrders}</strong>
          <span className="rh-kpi-meta">
            {metrics.pendingOrders} unpaid · {metrics.closedOrders} closed/refunded
          </span>
        </button>

        <button
          type="button"
          className="rh-kpi-card"
          onClick={() => onNavigate("orders", { orderFilter: "ready_to_work" })}
        >
          <span className="rh-kpi-label">Pending Delivery Work</span>
          <strong className="rh-kpi-value rh-kpi-value--warning">
            {metrics.pendingWorkCount}
          </strong>
          <span className="rh-kpi-meta">
            {metrics.urgentSlaCount > 0
              ? `${metrics.urgentSlaCount} at >48h SLA`
              : "Within 3-day SLA"}
          </span>
        </button>

        <button
          type="button"
          className="rh-kpi-card"
          onClick={() => onNavigate("orders", { orderFilter: "completed" })}
        >
          <span className="rh-kpi-label">Completed Orders</span>
          <strong className="rh-kpi-value rh-kpi-value--primary">
            {metrics.completedOrders}
          </strong>
          <span className="rh-kpi-meta">
            {metrics.paidOrders > 0
              ? `${Math.round((metrics.completedOrders / metrics.paidOrders) * 100)}% of paid delivered`
              : "Ready for delivery"}
          </span>
        </button>

        <button
          type="button"
          className="rh-kpi-card"
          onClick={() => onNavigate("customers")}
        >
          <span className="rh-kpi-label">Active Customers</span>
          <strong className="rh-kpi-value">
            {metrics.uniqueCustomersInWindow}
          </strong>
          <span className="rh-kpi-meta">
            {metrics.totalCustomersAllTime} total CRM profiles
          </span>
        </button>

        <button
          type="button"
          className="rh-kpi-card"
          onClick={() => onNavigate("free-checks")}
        >
          <span className="rh-kpi-label">Free Resume Checks</span>
          <strong className="rh-kpi-value">{metrics.totalChecksInWindow}</strong>
          <span className="rh-kpi-meta">
            {metrics.avgAiScore !== null
              ? `Avg AI Score: ${metrics.avgAiScore}/100`
              : "AI Readiness Checker"}
          </span>
        </button>
      </div>

      {/* Charts Row */}
      <div className="rh-two-col">
        <div className="rh-card">
          <div className="rh-card__head">
            <div>
              <h2>Revenue Trend</h2>
              <p className="rh-muted">Captured INR across paid orders</p>
            </div>
            <button
              type="button"
              className="rh-text-btn"
              onClick={() => onNavigate("revenue")}
            >
              Full Ledger →
            </button>
          </div>
          <RevenueBarChart data={revenueBuckets} />
        </div>

        <div className="rh-card">
          <div className="rh-card__head">
            <div>
              <h2>Lead &amp; Order Volume</h2>
              <p className="rh-muted">Free Resume Checks vs Paid Orders</p>
            </div>
            <button
              type="button"
              className="rh-text-btn"
              onClick={() => onNavigate("insights")}
            >
              Funnel Insights →
            </button>
          </div>
          <DualVolumeChart data={volumeBuckets} />
        </div>
      </div>

      {/* Active Queue Summary + Activity Timeline */}
      <div className="rh-two-col">
        <div className="rh-card">
          <div className="rh-card__head">
            <div>
              <h2>Order Status Snapshot</h2>
              <p className="rh-muted">Breakdown inside selected period</p>
            </div>
          </div>

          <HorizontalBreakdownBar
            items={[
              {
                label: "Paid & Active (New / In Progress)",
                valueText: `${orders.filter((o) => o.payment_status === "paid" && o.order_status !== "completed" && o.order_status !== "cancelled").length}`,
                ratio:
                  orders.length > 0
                    ? orders.filter(
                        (o) =>
                          o.payment_status === "paid" &&
                          o.order_status !== "completed" &&
                          o.order_status !== "cancelled"
                      ).length / orders.length
                    : 0,
                tone: "amber",
              },
              {
                label: "Completed & Delivered",
                valueText: `${metrics.completedOrders}`,
                ratio:
                  scopedOrders.length > 0
                    ? metrics.completedOrders / scopedOrders.length
                    : 0,
                tone: "teal",
              },
              {
                label: "Awaiting Checkout / Pending Payment",
                valueText: `${metrics.pendingOrders}`,
                ratio:
                  scopedOrders.length > 0
                    ? metrics.pendingOrders / scopedOrders.length
                    : 0,
                tone: "navy",
              },
              {
                label: "Cancelled / Refunded / Failed",
                valueText: `${metrics.closedOrders}`,
                ratio:
                  scopedOrders.length > 0
                    ? metrics.closedOrders / scopedOrders.length
                    : 0,
                tone: "red",
              },
            ]}
          />

          {urgentOrders.length > 0 && (
            <div className="rh-mini-list">
              <p className="rh-mini-list__title">Paid Queue Waiting Fulfillment</p>
              {urgentOrders.slice(0, 4).map((order) => (
                <button
                  key={order.id}
                  type="button"
                  className="rh-mini-list__row"
                  onClick={() =>
                    onNavigate("orders", { selectedOrderId: order.id })
                  }
                >
                  <div>
                    <strong>{order.full_name}</strong>
                    <span>
                      #{getShortId(order.id)} · {getPlanLabel(order.selected_plan)}
                    </span>
                  </div>
                  <div className="rh-mini-list__right">
                    {isOrderSlaUrgent(order) && (
                      <span className="status-pill status-pill--failed">
                        48h+ SLA
                      </span>
                    )}
                    <span className={`status-pill status-pill--${order.order_status}`}>
                      {STATUS_LABELS[order.order_status] ?? order.order_status}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="rh-card">
          <div className="rh-card__head">
            <div>
              <h2>Recent Activity</h2>
              <p className="rh-muted">Latest orders, payments, and AI checks</p>
            </div>
          </div>

          {recentActivity.length === 0 ? (
            <p className="rh-muted">No recent activity found.</p>
          ) : (
            <div className="rh-activity-feed">
              {recentActivity.map((event) => (
                <button
                  key={event.id}
                  type="button"
                  className="rh-activity-item"
                  onClick={() =>
                    onNavigate(event.targetSection, {
                      selectedOrderId:
                        event.targetSection === "orders" ? event.targetId : undefined,
                      selectedCheckId:
                        event.targetSection === "free-checks"
                          ? event.targetId
                          : undefined,
                    })
                  }
                >
                  <div className="rh-activity-item__body">
                    <strong>{event.title}</strong>
                    <span>{event.subtitle}</span>
                  </div>
                  <div className="rh-activity-item__meta">
                    <span className={`status-pill status-pill--${event.badgeVariant}`}>
                      {event.badgeText}
                    </span>
                    <time>{formatCompactDate(event.timestamp)}</time>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
