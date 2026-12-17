"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  filterRecordsByDatePreset,
  formatCompactDate,
  getDaysSince,
  parseAiCheckNotes,
  type AdminAnalyticsPayload,
  type AdminReferralsPayload,
  type AdminSectionId,
  type CustomerProfile,
  type DateRangePreset,
  type FreeCheckRecord,
  type OrderRecord,
  type ResumeVaultItem,
} from "@/lib/admin-types";
import { resolveOrderAmountPaise } from "@/lib/pricing";
import { AdminOverviewSection } from "./admin/AdminOverviewSection";

const AdminSectionFallback = () => (
  <div className="rh-card rh-empty-state">
    <p className="rh-muted">Loading section...</p>
  </div>
);

const AdminOrdersSection = dynamic(
  () => import("./admin/AdminOrdersSection").then((m) => m.AdminOrdersSection),
  { loading: AdminSectionFallback }
);
const AdminCustomersSection = dynamic(
  () =>
    import("./admin/AdminCustomersSection").then(
      (m) => m.AdminCustomersSection
    ),
  { loading: AdminSectionFallback }
);
const AdminResumesSection = dynamic(
  () =>
    import("./admin/AdminResumesSection").then((m) => m.AdminResumesSection),
  { loading: AdminSectionFallback }
);
const AdminFreeChecksSection = dynamic(
  () =>
    import("./admin/AdminFreeChecksSection").then(
      (m) => m.AdminFreeChecksSection
    ),
  { loading: AdminSectionFallback }
);
const AdminRevenueSection = dynamic(
  () =>
    import("./admin/AdminRevenueSection").then((m) => m.AdminRevenueSection),
  { loading: AdminSectionFallback }
);
const AdminReferralsSection = dynamic(
  () =>
    import("./admin/AdminReferralsSection").then(
      (m) => m.AdminReferralsSection
    ),
  { loading: AdminSectionFallback }
);
const AdminInsightsSection = dynamic(
  () =>
    import("./admin/AdminInsightsSection").then((m) => m.AdminInsightsSection),
  { loading: AdminSectionFallback }
);
const AdminSettingsSection = dynamic(
  () =>
    import("./admin/AdminSettingsSection").then((m) => m.AdminSettingsSection),
  { loading: AdminSectionFallback }
);

const SECTION_META: Record<
  AdminSectionId,
  { label: string; subtitle: string }
> = {
  overview: {
    label: "Overview",
    subtitle: "Executive metrics, revenue trends, and active work",
  },
  orders: {
    label: "Orders",
    subtitle: "Search, filter, verify payments, and deliver resumes",
  },
  customers: {
    label: "Customers",
    subtitle: "Unified student profiles, history, and conversions",
  },
  resumes: {
    label: "Resume Vault",
    subtitle: "Private bucket access and 30-day retention controls",
  },
  "free-checks": {
    label: "Free Checks",
    subtitle: "AI evaluations, Google quota monitor, and lead review",
  },
  revenue: {
    label: "Revenue & Payments",
    subtitle: "Plan split, add-on revenue, and Razorpay ledger",
  },
  referrals: {
    label: "Referrals & Payouts",
    subtitle: "Referral profiles, instant commissions, and manual UPI payouts",
  },
  insights: {
    label: "Business Insights",
    subtitle: "Conversion funnel, demand trends, and SLA health",
  },
  settings: {
    label: "Settings & Security",
    subtitle: "Admin profile, integration health, and session controls",
  },
};

export function AdminDashboard({ adminEmail }: { adminEmail: string }) {
  const [activeSection, setActiveSection] = useState<AdminSectionId>("overview");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [datePreset, setDatePreset] = useState<DateRangePreset>("30d");

  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [checks, setChecks] = useState<FreeCheckRecord[]>([]);
  const [analytics, setAnalytics] = useState<AdminAnalyticsPayload | null>(null);
  const [referrals, setReferrals] = useState<AdminReferralsPayload | null>(null);
  const [referralsError, setReferralsError] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [selectedCheckId, setSelectedCheckId] = useState<string | null>(null);
  const [orderQuickTabSeed, setOrderQuickTabSeed] = useState<string | undefined>(
    undefined
  );
  const [fileActionKey, setFileActionKey] = useState<string | null>(null);
  const [deletingPath, setDeletingPath] = useState<string | null>(null);
  const [dismissedNotifKey, setDismissedNotifKey] = useState<string | null>(null);

  const refreshReferralsOnly = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/referrals");
      const json = await res.json().catch(() => null);
      if (res.ok && json) {
        setReferrals(json);
        setReferralsError("");
      } else {
        setReferralsError(json?.error || "Failed to load referral records.");
      }
    } catch {
      setReferralsError("Failed to load referral records.");
    }
  }, []);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setError("");
    setReferralsError("");
    try {
      const [ordersRes, checksRes, analyticsRes, referralsRes] =
        await Promise.all([
          fetch("/api/admin/orders"),
          fetch("/api/admin/free-checks"),
          fetch("/api/admin/analytics"),
          fetch("/api/admin/referrals"),
        ]);

      const [ordersJson, checksJson, analyticsJson, referralsJson] =
        await Promise.all([
          ordersRes.json(),
          checksRes.json(),
          analyticsRes.json(),
          referralsRes.json().catch(() => null),
        ]);

      if (!ordersRes.ok) {
        throw new Error(ordersJson.error || "Failed to load orders.");
      }
      if (!checksRes.ok) {
        throw new Error(checksJson.error || "Failed to load free checks.");
      }

      setOrders(ordersJson.orders ?? []);
      setChecks(checksJson.checks ?? []);
      if (analyticsRes.ok) {
        setAnalytics(analyticsJson);
      }
      if (referralsRes.ok && referralsJson) {
        setReferrals(referralsJson);
        setReferralsError("");
      } else {
        setReferralsError(
          referralsJson?.error || "Could not load referral & payout records."
        );
      }
      setLastSyncedAt(new Date().toISOString());
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load dashboard data."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSidebarOpen(false);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  const scopedOrders = useMemo(
    () => filterRecordsByDatePreset(orders, datePreset),
    [orders, datePreset]
  );

  const scopedChecks = useMemo(
    () => filterRecordsByDatePreset(checks, datePreset),
    [checks, datePreset]
  );

  // Deduplicated Customers CRM
  const customers = useMemo<CustomerProfile[]>(() => {
    const map = new Map<string, CustomerProfile>();

    const ensure = (emailRaw: string, name: string, whatsapp: string, ts: string) => {
      const email = emailRaw.trim().toLowerCase();
      let existing = map.get(email);
      if (!existing) {
        existing = {
          email,
          fullName: name,
          whatsappNumber: whatsapp,
          collegeUniversity: null,
          degreeSpecialisation: null,
          careerStatus: null,
          targetRoles: [],
          orders: [],
          checks: [],
          totalSpent: 0,
          paidOrdersCount: 0,
          pendingOrdersCount: 0,
          freeChecksCount: 0,
          isConverted: false,
          firstSeenAt: ts,
          lastActivityAt: ts,
          latestAiScore: null,
        };
        map.set(email, existing);
      }
      if (new Date(ts) < new Date(existing.firstSeenAt)) existing.firstSeenAt = ts;
      if (new Date(ts) > new Date(existing.lastActivityAt)) existing.lastActivityAt = ts;
      return existing;
    };

    for (const o of orders) {
      const profile = ensure(o.email, o.full_name, o.whatsapp_number, o.created_at);
      profile.orders.push(o);
      if (!profile.collegeUniversity && o.college_university) {
        profile.collegeUniversity = o.college_university;
      }
      if (!profile.degreeSpecialisation && o.degree_specialisation) {
        profile.degreeSpecialisation = o.degree_specialisation;
      }
      if (!profile.careerStatus && o.career_status) {
        profile.careerStatus = o.career_status;
      }
      if (o.target_job_role && !profile.targetRoles.includes(o.target_job_role)) {
        profile.targetRoles.push(o.target_job_role);
      }
      if (o.payment_status === "paid") {
        profile.paidOrdersCount += 1;
        profile.totalSpent =
          Math.round(profile.totalSpent * 100 + resolveOrderAmountPaise(o)) / 100;
      } else if (o.payment_status === "pending" && o.order_status !== "cancelled") {
        profile.pendingOrdersCount += 1;
      }
    }

    for (const c of checks) {
      const profile = ensure(c.email, c.full_name, c.whatsapp_number, c.created_at);
      profile.checks.push(c);
      profile.freeChecksCount += 1;
      if (c.target_job_role && !profile.targetRoles.includes(c.target_job_role)) {
        profile.targetRoles.push(c.target_job_role);
      }
      if (profile.latestAiScore === null) {
        const meta = parseAiCheckNotes(c.admin_notes);
        if (meta.score !== null) profile.latestAiScore = meta.score;
      }
    }

    const list = Array.from(map.values()).map((c) => ({
      ...c,
      isConverted: c.freeChecksCount > 0 && c.paidOrdersCount > 0,
    }));

    list.sort(
      (a, b) =>
        new Date(b.lastActivityAt).getTime() -
        new Date(a.lastActivityAt).getTime()
    );
    return list;
  }, [orders, checks]);

  // Unified Private Storage Resume Vault
  const storedPathSet = useMemo(() => {
    if (!analytics?.storedPaths) return null;
    return new Set(analytics.storedPaths);
  }, [analytics?.storedPaths]);

  const resumes = useMemo<ResumeVaultItem[]>(() => {
    const list: ResumeVaultItem[] = [];
    for (const o of orders) {
      const ageDays = getDaysSince(o.created_at);
      list.push({
        id: o.id,
        source: "order",
        createdAt: o.created_at,
        customerName: o.full_name,
        customerEmail: o.email,
        targetRole: o.target_job_role,
        filePath: o.resume_file_path,
        originalName: o.resume_original_name,
        mimeType: o.resume_mime_type,
        sizeBytes: o.resume_size_bytes,
        processingStatus: o.order_status,
        paymentStatus: o.payment_status,
        ageDays,
        retentionDue: ageDays >= 30,
        existsInStorage: storedPathSet
          ? storedPathSet.has(o.resume_file_path)
          : null,
        adminNotes: o.admin_notes,
      });
    }
    for (const c of checks) {
      const ageDays = getDaysSince(c.created_at);
      list.push({
        id: c.id,
        source: "free-check",
        createdAt: c.created_at,
        customerName: c.full_name,
        customerEmail: c.email,
        targetRole: c.target_job_role,
        filePath: c.resume_file_path,
        originalName: c.resume_original_name,
        mimeType: c.resume_mime_type,
        sizeBytes: c.resume_size_bytes,
        processingStatus: c.feedback_status,
        ageDays,
        retentionDue: ageDays >= 30,
        existsInStorage: storedPathSet
          ? storedPathSet.has(c.resume_file_path)
          : null,
        adminNotes: c.admin_notes,
      });
    }
    list.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    return list;
  }, [orders, checks, storedPathSet]);

  const newPaidOrdersCount = useMemo(
    () =>
      orders.filter(
        (o) => o.payment_status === "paid" && o.order_status === "new"
      ).length,
    [orders]
  );

  const pendingChecksCount = useMemo(
    () => checks.filter((c) => c.feedback_status === "new").length,
    [checks]
  );

  const handleNavigate = (
    section: AdminSectionId,
    opts?: {
      orderFilter?: string;
      selectedOrderId?: string;
      selectedCheckId?: string;
    }
  ) => {
    setActiveSection(section);
    setSidebarOpen(false);
    if (opts?.orderFilter !== undefined) {
      setOrderQuickTabSeed(opts.orderFilter);
    }
    if (opts?.selectedOrderId !== undefined) {
      setSelectedOrderId(opts.selectedOrderId);
    }
    if (opts?.selectedCheckId !== undefined) {
      setSelectedCheckId(opts.selectedCheckId);
    }
  };

  const handleResumeFileAction = async (
    path: string,
    originalName: string,
    mode: "download" | "preview"
  ) => {
    const key = `${mode}:${path}`;
    setFileActionKey(key);
    setError("");
    try {
      const params = new URLSearchParams({ path, name: originalName, mode });
      const res = await fetch(`/api/admin/resumes/download?${params.toString()}`);
      const json = await res.json();
      if (!res.ok || !json.url) {
        throw new Error(json.error || "Could not generate resume link.");
      }
      window.open(json.url, "_blank", "noopener,noreferrer");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not access resume file."
      );
    } finally {
      setFileActionKey(null);
    }
  };

  const handleDeleteStoredResume = async (item: ResumeVaultItem) => {
    setDeletingPath(item.filePath);
    setError("");
    try {
      const res = await fetch("/api/admin/resumes/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          source: item.source,
          id: item.id,
          path: item.filePath,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Could not purge stored resume.");
      }

      setAnalytics((prev) =>
        prev
          ? {
              ...prev,
              storedPaths: prev.storedPaths.filter((p) => p !== item.filePath),
            }
          : prev
      );
      if (item.source === "order") {
        setOrders((prev) =>
          prev.map((o) =>
            o.id === item.id ? { ...o, admin_notes: json.admin_notes } : o
          )
        );
      } else {
        setChecks((prev) =>
          prev.map((c) =>
            c.id === item.id ? { ...c, admin_notes: json.admin_notes } : c
          )
        );
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to purge stored file."
      );
    } finally {
      setDeletingPath(null);
    }
  };

  const notifKey = `${newPaidOrdersCount}:${orders[0]?.id ?? ""}`;

  const pendingPayoutsCount = useMemo(
    () =>
      (referrals?.payoutRequests ?? []).filter((p) => p.status === "requested")
        .length,
    [referrals]
  );

  const navItems: {
    id: AdminSectionId;
    label: string;
    badge?: number;
    badgeTone?: "accent" | "neutral";
  }[] = [
    { id: "overview", label: "Overview" },
    {
      id: "orders",
      label: "Orders",
      badge: newPaidOrdersCount > 0 ? newPaidOrdersCount : orders.length,
      badgeTone: newPaidOrdersCount > 0 ? "accent" : "neutral",
    },
    { id: "customers", label: "Customers", badge: customers.length },
    { id: "resumes", label: "Resume Vault", badge: resumes.length },
    {
      id: "free-checks",
      label: "Free Checks",
      badge: pendingChecksCount > 0 ? pendingChecksCount : checks.length,
    },
    { id: "revenue", label: "Revenue & Payments" },
    {
      id: "referrals",
      label: "Referrals & Payouts",
      badge: pendingPayoutsCount > 0 ? pendingPayoutsCount : undefined,
      badgeTone: pendingPayoutsCount > 0 ? "accent" : "neutral",
    },
    { id: "insights", label: "Business Insights" },
    { id: "settings", label: "Settings & Security" },
  ];

  const meta = SECTION_META[activeSection];

  return (
    <div className="rh-admin-root">
      {sidebarOpen && (
        <div
          className="rh-sidebar-backdrop"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left Sidebar Navigation */}
      <aside
        className={`rh-sidebar${sidebarOpen ? " is-open" : ""}`}
        aria-label="Admin Navigation"
      >
        <div className="rh-sidebar__brand">
          <div className="rh-sidebar__logo">
            <span className="rh-sidebar__mark" aria-hidden="true">
              RH
            </span>
            <div>
              <strong>ResumeHelp</strong>
              <span>Founder Console</span>
            </div>
          </div>
          <button
            type="button"
            className="rh-sidebar__close"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close navigation menu"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <nav className="rh-sidebar__nav">
          {navItems.map((item) => {
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`rh-nav-item${active ? " is-active" : ""}`}
                onClick={() => handleNavigate(item.id)}
              >
                <span>{item.label}</span>
                {item.badge !== undefined && (
                  <span
                    className={`rh-nav-badge${
                      item.badgeTone === "accent" ? " is-accent" : ""
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="rh-sidebar__footer">
          <div className="rh-sidebar__user">
            <span>Signed in as</span>
            <strong>{adminEmail}</strong>
          </div>
          <Link href="/" className="rh-sidebar__site-link">
            View Live Site ↗
          </Link>
        </div>
      </aside>

      {/* Main Content Workspace */}
      <div className="rh-main-wrap">
        <header className="rh-topbar">
          <div className="rh-topbar__left">
            <button
              type="button"
              className="rh-menu-btn"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation menu"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <line x1="3" y1="6" x2="21" y2="6" />
                <line x1="3" y1="12" x2="21" y2="12" />
                <line x1="3" y1="18" x2="21" y2="18" />
              </svg>
            </button>
            <div>
              <h1>{meta.label}</h1>
              <p className="rh-muted">{meta.subtitle}</p>
            </div>
          </div>

          <div className="rh-topbar__controls">
            <div className="rh-date-pills" role="group" aria-label="Date window">
              {(
                [
                  { id: "7d", label: "7D" },
                  { id: "30d", label: "30D" },
                  { id: "90d", label: "90D" },
                  { id: "all", label: "All" },
                ] as const
              ).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className={`rh-date-pill${
                    datePreset === preset.id ? " is-active" : ""
                  }`}
                  onClick={() => setDatePreset(preset.id)}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            {lastSyncedAt && (
              <span className="rh-sync-label">
                Synced {formatCompactDate(lastSyncedAt)}
              </span>
            )}

            <button
              type="button"
              className="btn btn--secondary btn--sm"
              disabled={loading}
              onClick={fetchAll}
            >
              {loading ? "Syncing..." : "Refresh"}
            </button>
          </div>
        </header>

        <div className="rh-workspace-body">
          {/* New Paid Order Notification Strip */}
          {newPaidOrdersCount > 0 &&
            dismissedNotifKey !== notifKey &&
            activeSection !== "orders" && (
              <div className="rh-notif-banner">
                <span>
                  <strong>
                    {newPaidOrdersCount} new paid{" "}
                    {newPaidOrdersCount === 1 ? "order" : "orders"}
                  </strong>{" "}
                  waiting to start resume drafting.
                </span>
                <div className="rh-inline-actions">
                  <button
                    type="button"
                    className="btn btn--primary btn--sm"
                    onClick={() =>
                      handleNavigate("orders", { orderFilter: "ready_to_work" })
                    }
                  >
                    Open Queue
                  </button>
                  <button
                    type="button"
                    className="rh-text-btn"
                    onClick={() => setDismissedNotifKey(notifKey)}
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            )}

          {error && (
            <div className="form-error-banner" role="alert">
              <span>{error}</span>
              <button
                type="button"
                className="rh-text-btn"
                onClick={() => setError("")}
              >
                Dismiss
              </button>
            </div>
          )}

          {loading && orders.length === 0 && checks.length === 0 ? (
            <div className="rh-card rh-empty-state">
              <p>Loading ResumeHelp Admin Console...</p>
            </div>
          ) : (
            <>
              {activeSection === "overview" && (
                <AdminOverviewSection
                  orders={orders}
                  scopedOrders={scopedOrders}
                  scopedChecks={scopedChecks}
                  customers={customers}
                  datePreset={datePreset}
                  onNavigate={handleNavigate}
                />
              )}

              {activeSection === "orders" && (
                <AdminOrdersSection
                  key={orderQuickTabSeed ?? "default"}
                  orders={orders}
                  selectedOrderId={selectedOrderId}
                  onSelectOrder={setSelectedOrderId}
                  initialQuickTab={orderQuickTabSeed}
                  onOrderUpdated={(updated) => {
                    setOrders((prev) =>
                      prev.map((o) => (o.id === updated.id ? updated : o))
                    );
                    void refreshReferralsOnly();
                  }}
                  onResumeAction={handleResumeFileAction}
                  fileActionKey={fileActionKey}
                  onError={setError}
                />
              )}

              {activeSection === "customers" && (
                <AdminCustomersSection
                  customers={customers}
                  onNavigateRecord={handleNavigate}
                />
              )}

              {activeSection === "resumes" && (
                <AdminResumesSection
                  items={resumes}
                  onResumeAction={handleResumeFileAction}
                  onDeleteStoredResume={handleDeleteStoredResume}
                  fileActionKey={fileActionKey}
                  deletingPath={deletingPath}
                  onOpenRecord={handleNavigate}
                />
              )}

              {activeSection === "free-checks" && (
                <AdminFreeChecksSection
                  checks={checks}
                  analytics={analytics}
                  selectedCheckId={selectedCheckId}
                  onSelectCheck={setSelectedCheckId}
                  onCheckUpdated={(updated) =>
                    setChecks((prev) =>
                      prev.map((c) => (c.id === updated.id ? updated : c))
                    )
                  }
                  onResumeAction={handleResumeFileAction}
                  fileActionKey={fileActionKey}
                  onError={setError}
                />
              )}

              {activeSection === "revenue" && (
                <AdminRevenueSection
                  scopedOrders={scopedOrders}
                  onOpenOrder={handleNavigate}
                  onOrderUpdated={(updated) => {
                    setOrders((prev) =>
                      prev.map((o) => (o.id === updated.id ? updated : o))
                    );
                    void refreshReferralsOnly();
                  }}
                  onError={setError}
                />
              )}

              {activeSection === "referrals" && (
                <AdminReferralsSection
                  referrals={referrals}
                  loadError={referralsError}
                  onRefresh={fetchAll}
                  onError={setError}
                />
              )}

              {activeSection === "insights" && (
                <AdminInsightsSection
                  orders={orders}
                  checks={checks}
                  customers={customers}
                  resumes={resumes}
                  onNavigate={handleNavigate}
                />
              )}

              {activeSection === "settings" && (
                <AdminSettingsSection
                  adminEmail={adminEmail}
                  analytics={analytics}
                />
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
