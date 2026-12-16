"use client";

import { useMemo } from "react";
import {
  isOrderSlaUrgent,
  parseAiCheckNotes,
  type AdminSectionId,
  type CustomerProfile,
  type FreeCheckRecord,
  type OrderRecord,
  type ResumeVaultItem,
} from "@/lib/admin-types";
import { getAddonLabels, normalizePlanId } from "@/lib/pricing";
import { HorizontalBreakdownBar } from "./AdminCharts";

interface AdminInsightsSectionProps {
  orders: OrderRecord[];
  checks: FreeCheckRecord[];
  customers: CustomerProfile[];
  resumes: ResumeVaultItem[];
  onNavigate: (
    section: AdminSectionId,
    opts?: { orderFilter?: string }
  ) => void;
}

export function AdminInsightsSection({
  orders,
  checks,
  customers,
  resumes,
  onNavigate,
}: AdminInsightsSectionProps) {
  const insights = useMemo(() => {
    // 1. Free-to-Paid Funnel
    const freeLeads = customers.filter((c) => c.freeChecksCount > 0);
    const convertedFromFree = freeLeads.filter((c) => c.paidOrdersCount > 0);
    const conversionRate =
      freeLeads.length > 0
        ? Math.round((convertedFromFree.length / freeLeads.length) * 100)
        : 0;

    // 2. Add-on attach rates on paid orders
    const paidOrders = orders.filter((o) => o.payment_status === "paid");
    let ordersWithAddon = 0;
    let premiumPaidCount = 0;
    let urgentSlaCount = 0;
    const roleCounts = new Map<string, number>();
    const collegeCounts = new Map<string, number>();

    for (const o of paidOrders) {
      if (getAddonLabels(o.addons).length > 0) ordersWithAddon += 1;
      if (normalizePlanId(o.selected_plan) === "premium") premiumPaidCount += 1;
    }
    for (const o of orders) {
      if (isOrderSlaUrgent(o)) urgentSlaCount += 1;
      const role = o.target_job_role.trim();
      if (role) roleCounts.set(role, (roleCounts.get(role) ?? 0) + 1);
      const col = o.college_university.trim();
      if (col) collegeCounts.set(col, (collegeCounts.get(col) ?? 0) + 1);
    }
    for (const c of checks) {
      const role = c.target_job_role.trim();
      if (role) roleCounts.set(role, (roleCounts.get(role) ?? 0) + 1);
    }

    const topRoles = Array.from(roleCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);
    const maxRoleCount = topRoles[0]?.[1] ?? 1;

    const topColleges = Array.from(collegeCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);

    const pendingCheckoutCount = orders.filter(
      (o) => o.payment_status === "pending" && o.order_status !== "cancelled"
    ).length;

    const retentionDueFiles = resumes.filter(
      (r) => r.retentionDue && r.existsInStorage !== false
    ).length;

    const lowScoreLeads = checks.filter((c) => {
      const meta = parseAiCheckNotes(c.admin_notes);
      return meta.score !== null && meta.score < 60;
    }).length;

    // Data-backed founder recommendations
    const recommendations: {
      title: string;
      detail: string;
      ctaLabel: string;
      section: AdminSectionId;
      orderFilter?: string;
    }[] = [];

    if (urgentSlaCount > 0) {
      recommendations.push({
        title: `${urgentSlaCount} paid order${urgentSlaCount === 1 ? "" : "s"} approaching 3-day delivery SLA`,
        detail:
          "Prioritize these orders immediately so delivery stays within your promised 3-day window.",
        ctaLabel: "Review Urgent Orders",
        section: "orders",
        orderFilter: "urgent_sla",
      });
    }

    if (pendingCheckoutCount > 0) {
      recommendations.push({
        title: `${pendingCheckoutCount} checkout order${pendingCheckoutCount === 1 ? " is" : "s are"} pending payment`,
        detail:
          "Run 'Verify with Razorpay' in case payment succeeded without a browser callback, or follow up via WhatsApp.",
        ctaLabel: "Inspect Pending Payments",
        section: "orders",
        orderFilter: "needs_payment",
      });
    }

    if (retentionDueFiles > 0) {
      recommendations.push({
        title: `${retentionDueFiles} uploaded resume${retentionDueFiles === 1 ? "" : "s"} exceed 30-day retention`,
        detail:
          "Your Privacy Notice commits to deleting uploaded resumes 30 days after delivery. Purge eligible storage objects in Resume Vault.",
        ctaLabel: "Open Resume Vault",
        section: "resumes",
      });
    }

    if (lowScoreLeads > 0 && conversionRate < 20) {
      recommendations.push({
        title: `${lowScoreLeads} Free Check submissions scored below 60/100`,
        detail:
          "Students scoring Needs Improvement are prime candidates for Student Standard (₹249). Use WhatsApp follow-up on high-intent roles.",
        ctaLabel: "View Free Check Leads",
        section: "free-checks",
      });
    }

    return {
      freeLeadsCount: freeLeads.length,
      convertedCount: convertedFromFree.length,
      conversionRate,
      paidCount: paidOrders.length,
      addonAttachRate:
        paidOrders.length > 0
          ? Math.round((ordersWithAddon / paidOrders.length) * 100)
          : 0,
      premiumShareRate:
        paidOrders.length > 0
          ? Math.round((premiumPaidCount / paidOrders.length) * 100)
          : 0,
      topRoles,
      maxRoleCount,
      topColleges,
      recommendations,
    };
  }, [orders, checks, customers, resumes]);

  return (
    <div className="rh-section-stack">
      <div className="rh-kpi-grid rh-kpi-grid--4">
        <div className="rh-kpi-card">
          <span className="rh-kpi-label">Free → Paid Conversion</span>
          <strong className="rh-kpi-value rh-kpi-value--accent">
            {insights.conversionRate}%
          </strong>
          <span className="rh-kpi-meta">
            {insights.convertedCount} of {insights.freeLeadsCount} free users ordered
          </span>
        </div>

        <div className="rh-kpi-card">
          <span className="rh-kpi-label">Add-on Attach Rate</span>
          <strong className="rh-kpi-value rh-kpi-value--primary">
            {insights.addonAttachRate}%
          </strong>
          <span className="rh-kpi-meta">
            Across {insights.paidCount} paid orders
          </span>
        </div>

        <div className="rh-kpi-card">
          <span className="rh-kpi-label">Premium Mix Share</span>
          <strong className="rh-kpi-value">{insights.premiumShareRate}%</strong>
          <span className="rh-kpi-meta">Student Premium (₹699) vs Standard</span>
        </div>

        <div className="rh-kpi-card">
          <span className="rh-kpi-label">Top Demanded Role</span>
          <strong className="rh-kpi-value rh-kpi-value--sm">
            {insights.topRoles[0]?.[0] ?? "—"}
          </strong>
          <span className="rh-kpi-meta">
            {insights.topRoles[0]
              ? `${insights.topRoles[0][1]} total requests`
              : "No submissions yet"}
          </span>
        </div>
      </div>

      <div className="rh-two-col">
        <div className="rh-card">
          <div className="rh-card__head">
            <div>
              <h2>Most Requested Target Roles</h2>
              <p className="rh-muted">Combined across Paid Orders &amp; Free Checks</p>
            </div>
          </div>

          {insights.topRoles.length === 0 ? (
            <p className="rh-muted">No target roles submitted yet.</p>
          ) : (
            <HorizontalBreakdownBar
              items={insights.topRoles.map(([role, count], idx) => ({
                label: role,
                valueText: `${count}`,
                ratio: count / insights.maxRoleCount,
                tone: idx % 2 === 0 ? "navy" : "teal",
              }))}
            />
          )}
        </div>

        <div className="rh-card">
          <div className="rh-card__head">
            <div>
              <h2>Top Student Colleges</h2>
              <p className="rh-muted">From paid order submissions</p>
            </div>
          </div>

          {insights.topColleges.length === 0 ? (
            <p className="rh-muted">No college records yet.</p>
          ) : (
            <div className="rh-mini-list">
              {insights.topColleges.map(([college, count]) => (
                <div key={college} className="rh-mini-list__static-row">
                  <strong>{college}</strong>
                  <span className="status-pill status-pill--neutral">
                    {count} {count === 1 ? "order" : "orders"}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="rh-card">
        <div className="rh-card__head">
          <div>
            <h2>Founder Action Recommendations</h2>
            <p className="rh-muted">
              Generated live from your current orders, SLA timers, and retention age
            </p>
          </div>
        </div>

        {insights.recommendations.length === 0 ? (
          <div className="rh-inline-success">
            Operations look healthy — no urgent SLA risks, pending checkouts, or
            overdue 30-day resume deletions detected right now.
          </div>
        ) : (
          <div className="rh-recommendation-list">
            {insights.recommendations.map((rec) => (
              <div key={rec.title} className="rh-recommendation-item">
                <div>
                  <strong>{rec.title}</strong>
                  <p className="rh-muted">{rec.detail}</p>
                </div>
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={() =>
                    onNavigate(rec.section, { orderFilter: rec.orderFilter })
                  }
                >
                  {rec.ctaLabel}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
