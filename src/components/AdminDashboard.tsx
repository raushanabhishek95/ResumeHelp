"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { formatFileSize } from "@/lib/file-validation";
import {
  formatRupees,
  getAddonLabels,
  getPlanLabel,
} from "@/lib/pricing";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import {
  FEEDBACK_STATUSES,
  ORDER_STATUSES,
  PAYMENT_STATUSES,
} from "@/lib/validation";

interface OrderRecord {
  id: string;
  created_at: string;
  full_name: string;
  email: string;
  whatsapp_number: string;
  college_university: string;
  degree_specialisation: string;
  graduation_year: number | string | null;
  career_status: string;
  target_job_role: string;
  additional_requirements: string | null;
  selected_plan: string;
  addons: unknown;
  total_amount: number;
  resume_file_path: string;
  resume_original_name: string;
  resume_mime_type: string;
  resume_size_bytes: number;
  information_consent: boolean;
  privacy_consent: boolean;
  payment_status: string;
  payment_reference: string | null;
  paid_at: string | null;
  order_status: string;
  admin_notes: string | null;
}

interface FreeCheckRecord {
  id: string;
  created_at: string;
  full_name: string;
  email: string;
  whatsapp_number: string;
  target_job_role: string;
  additional_notes: string | null;
  resume_file_path: string;
  resume_original_name: string;
  resume_mime_type: string;
  resume_size_bytes: number;
  information_consent: boolean;
  privacy_consent: boolean;
  feedback_status: string;
  admin_notes: string | null;
  email_submission_count: number;
}

interface OrderDraft {
  payment_status: string;
  order_status: string;
  payment_reference: string;
  admin_notes: string;
}

interface CheckDraft {
  feedback_status: string;
  admin_notes: string;
}

type OrderQuickFilter =
  | "all"
  | "needs_payment"
  | "ready_to_work"
  | "in_progress"
  | "completed"
  | "closed";

type CheckQuickFilter = "all" | "pending_review" | "in_progress" | "completed" | "duplicates";

type OrderSortMode = "newest" | "oldest" | "highest_amount" | "unpaid_first";

type OrderMessageTemplate = "payment" | "call" | "delivery";

const LABEL_MAP: Record<string, string> = {
  pending: "Pending",
  paid: "Paid",
  failed: "Failed",
  refunded: "Refunded",
  new: "New",
  in_progress: "In Progress",
  completed: "Completed",
  cancelled: "Cancelled",
};

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function formatCompactDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function getShortId(id: string): string {
  return id.slice(0, 8).toUpperCase();
}

function getFileExtensionLabel(fileName: string): string {
  const parts = fileName.split(".");
  const ext = parts.length > 1 ? parts[parts.length - 1] : "FILE";
  return ext.toUpperCase();
}

function normalizeWhatsAppDigits(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith("0")) {
    return `91${digits.slice(1)}`;
  }
  return digits;
}

function buildWhatsAppUrl(phone: string, text: string): string {
  const digits = normalizeWhatsAppDigits(phone);
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

function buildOrderMessage(
  order: OrderRecord,
  template: OrderMessageTemplate
): string {
  const firstName = order.full_name.trim().split(/\s+/)[0] || "there";
  const shortId = getShortId(order.id);
  const planName = getPlanLabel(order.selected_plan);
  const addonLabels = getAddonLabels(order.addons);
  const addonsPart =
    addonLabels.length > 0 ? ` + ${addonLabels.join(", ")}` : "";

  if (template === "payment") {
    return `Hi ${firstName}, thanks for your ResumeHelp order (#${shortId}) for ${planName}${addonsPart} (Total: ${formatRupees(order.total_amount)}). Please confirm here so I can share the UPI details and get started on your resume.`;
  }
  if (template === "call") {
    return `Hi ${firstName}, your payment for ResumeHelp Order #${shortId} (${planName}) is confirmed! Let me know your preferred 15-20 minute slot today or tomorrow for our personal call (WhatsApp or Google Meet).`;
  }
  return `Hi ${firstName}, your ResumeHelp order (#${shortId}) is ready! I've sent your resume files to ${order.email}. Please check and let me know within 5 days if you need any fix or revision.`;
}

function buildCheckMessage(check: FreeCheckRecord): string {
  const firstName = check.full_name.trim().split(/\s+/)[0] || "there";
  return `Hi ${firstName}, I reviewed your resume for ${check.target_job_role} submitted on ResumeHelp. Here is my 5-point feedback:`;
}

function escapeCsvCell(value: unknown): string {
  const str = value === null || value === undefined ? "" : String(value);
  return `"${str.replace(/"/g, '""')}"`;
}

function downloadCsvFile(filename: string, headers: string[], rows: unknown[][]) {
  const lines = [
    headers.map(escapeCsvCell).join(","),
    ...rows.map((row) => row.map(escapeCsvCell).join(",")),
  ];
  const blob = new Blob(["\uFEFF" + lines.join("\r\n")], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function ResumeFileBox({
  filePath,
  originalName,
  sizeBytes,
  fileActionKey,
  onAction,
}: {
  filePath: string;
  originalName: string;
  sizeBytes: number;
  fileActionKey: string | null;
  onAction: (path: string, name: string, mode: "download" | "preview") => void;
}) {
  const isPdf = filePath.toLowerCase().endsWith(".pdf");
  const previewKey = `preview:${filePath}`;
  const downloadKey = `download:${filePath}`;

  return (
    <div className="admin-file-box">
      <div className="admin-file-box__info">
        <span className="admin-file-ext">
          {getFileExtensionLabel(originalName)}
        </span>
        <div>
          <strong>{originalName}</strong>
          <p className="field__hint">{formatFileSize(sizeBytes)}</p>
        </div>
      </div>
      <div className="admin-file-box__actions">
        {isPdf && (
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            disabled={fileActionKey === previewKey}
            onClick={() => onAction(filePath, originalName, "preview")}
          >
            {fileActionKey === previewKey ? "Opening..." : "Preview PDF"}
          </button>
        )}
        <button
          type="button"
          className="btn btn--primary btn--sm"
          disabled={fileActionKey === downloadKey}
          onClick={() => onAction(filePath, originalName, "download")}
        >
          {fileActionKey === downloadKey ? "Downloading..." : "Download"}
        </button>
      </div>
    </div>
  );
}

export function AdminDashboard({ adminEmail }: { adminEmail: string }) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<"orders" | "free-checks">("orders");

  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [checks, setChecks] = useState<FreeCheckRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  // Selection & responsive detail state
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [selectedCheckId, setSelectedCheckId] = useState<string | null>(null);
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);

  // Orders filters & sorting (instant client-side, never wipes unsaved edits)
  const [orderSearch, setOrderSearch] = useState("");
  const [orderQuickFilter, setOrderQuickFilter] =
    useState<OrderQuickFilter>("all");
  const [paymentFilter, setPaymentFilter] = useState("all");
  const [orderFilter, setOrderFilter] = useState("all");
  const [planFilter, setPlanFilter] = useState("all");
  const [orderSort, setOrderSort] = useState<OrderSortMode>("newest");

  // Free checks filters
  const [emailSearch, setEmailSearch] = useState("");
  const [checkQuickFilter, setCheckQuickFilter] =
    useState<CheckQuickFilter>("all");
  const [feedbackFilter, setFeedbackFilter] = useState("all");

  // Local editable drafts per item
  const [orderDrafts, setOrderDrafts] = useState<Record<string, OrderDraft>>({});
  const [checkDrafts, setCheckDrafts] = useState<Record<string, CheckDraft>>({});

  // Action feedback states
  const [savingId, setSavingId] = useState<string | null>(null);
  const [savedNoticeId, setSavedNoticeId] = useState<string | null>(null);
  const [fileActionKey, setFileActionKey] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [messageTemplate, setMessageTemplate] =
    useState<OrderMessageTemplate>("payment");

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [ordersRes, checksRes] = await Promise.all([
        fetch("/api/admin/orders"),
        fetch("/api/admin/free-checks"),
      ]);

      const ordersJson = await ordersRes.json();
      const checksJson = await checksRes.json();

      if (!ordersRes.ok) {
        throw new Error(ordersJson.error || "Failed to load orders.");
      }
      if (!checksRes.ok) {
        throw new Error(checksJson.error || "Failed to load free checks.");
      }

      const loadedOrders: OrderRecord[] = ordersJson.orders ?? [];
      const loadedChecks: FreeCheckRecord[] = checksJson.checks ?? [];

      setOrders(loadedOrders);
      setChecks(loadedChecks);

      setOrderDrafts(
        Object.fromEntries(
          loadedOrders.map((o) => [
            o.id,
            {
              payment_status: o.payment_status,
              order_status: o.order_status,
              payment_reference: o.payment_reference ?? "",
              admin_notes: o.admin_notes ?? "",
            },
          ])
        )
      );

      setCheckDrafts(
        Object.fromEntries(
          loadedChecks.map((c) => [
            c.id,
            {
              feedback_status: c.feedback_status,
              admin_notes: c.admin_notes ?? "",
            },
          ])
        )
      );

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
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && mobileDetailOpen) {
        setMobileDetailOpen(false);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [mobileDetailOpen]);

  // Global KPI stats (single-pass computation from full unfiltered lists)
  const stats = useMemo(() => {
    let paidRevenue = 0;
    let paidCount = 0;
    let pendingRevenue = 0;
    let pendingPaymentCount = 0;
    let activeWorkCount = 0;
    let completedOrdersCount = 0;

    for (const o of orders) {
      if (o.payment_status === "paid") {
        paidCount += 1;
        paidRevenue += o.total_amount || 0;
        if (o.order_status === "new" || o.order_status === "in_progress") {
          activeWorkCount += 1;
        }
      } else if (
        o.payment_status === "pending" &&
        o.order_status !== "cancelled"
      ) {
        pendingPaymentCount += 1;
        pendingRevenue += o.total_amount || 0;
      }
      if (o.order_status === "completed") {
        completedOrdersCount += 1;
      }
    }

    let checkNewCount = 0;
    let checkInProgressCount = 0;
    let checkCompletedCount = 0;
    let duplicateChecksCount = 0;

    for (const c of checks) {
      if (c.feedback_status === "new") checkNewCount += 1;
      else if (c.feedback_status === "in_progress") checkInProgressCount += 1;
      else if (c.feedback_status === "completed") checkCompletedCount += 1;
      if (c.email_submission_count > 1) duplicateChecksCount += 1;
    }

    return {
      totalOrders: orders.length,
      paidRevenue,
      paidCount,
      pendingRevenue,
      pendingPaymentCount,
      activeWorkCount,
      completedOrdersCount,
      totalChecks: checks.length,
      checkNewCount,
      checkInProgressCount,
      checkCompletedCount,
      pendingChecksCount: checkNewCount + checkInProgressCount,
      duplicateChecksCount,
    };
  }, [orders, checks]);

  const filteredOrders = useMemo(() => {
    const query = orderSearch.trim().toLowerCase();

    const list = orders.filter((order) => {
      if (orderQuickFilter === "needs_payment") {
        if (
          order.payment_status !== "pending" ||
          order.order_status === "cancelled"
        ) {
          return false;
        }
      } else if (orderQuickFilter === "ready_to_work") {
        if (
          order.payment_status !== "paid" ||
          (order.order_status !== "new" && order.order_status !== "in_progress")
        ) {
          return false;
        }
      } else if (orderQuickFilter === "in_progress") {
        if (order.order_status !== "in_progress") return false;
      } else if (orderQuickFilter === "completed") {
        if (order.order_status !== "completed") return false;
      } else if (orderQuickFilter === "closed") {
        if (
          order.order_status !== "cancelled" &&
          order.payment_status !== "refunded" &&
          order.payment_status !== "failed"
        ) {
          return false;
        }
      }

      if (paymentFilter !== "all" && order.payment_status !== paymentFilter) {
        return false;
      }
      if (orderFilter !== "all" && order.order_status !== orderFilter) {
        return false;
      }
      if (planFilter !== "all" && order.selected_plan !== planFilter) {
        return false;
      }

      if (!query) return true;

      return (
        order.id.toLowerCase().includes(query) ||
        order.full_name.toLowerCase().includes(query) ||
        order.email.toLowerCase().includes(query) ||
        order.whatsapp_number.toLowerCase().includes(query) ||
        order.target_job_role.toLowerCase().includes(query) ||
        order.college_university.toLowerCase().includes(query) ||
        (order.payment_reference ?? "").toLowerCase().includes(query)
      );
    });

    const sorted = [...list];
    if (orderSort === "oldest") {
      sorted.sort(
        (a, b) =>
          new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
      );
    } else if (orderSort === "highest_amount") {
      sorted.sort((a, b) => b.total_amount - a.total_amount);
    } else if (orderSort === "unpaid_first") {
      sorted.sort((a, b) => {
        const aScore = a.payment_status === "pending" ? 0 : 1;
        const bScore = b.payment_status === "pending" ? 0 : 1;
        if (aScore !== bScore) return aScore - bScore;
        return (
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        );
      });
    } else {
      sorted.sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
    }

    return sorted;
  }, [
    orders,
    orderSearch,
    orderQuickFilter,
    paymentFilter,
    orderFilter,
    planFilter,
    orderSort,
  ]);

  const filteredChecks = useMemo(() => {
    const query = emailSearch.trim().toLowerCase();

    return checks.filter((check) => {
      if (checkQuickFilter === "pending_review") {
        if (check.feedback_status !== "new") return false;
      } else if (checkQuickFilter === "in_progress") {
        if (check.feedback_status !== "in_progress") return false;
      } else if (checkQuickFilter === "completed") {
        if (check.feedback_status !== "completed") return false;
      } else if (checkQuickFilter === "duplicates") {
        if (check.email_submission_count <= 1) return false;
      }

      if (
        feedbackFilter !== "all" &&
        check.feedback_status !== feedbackFilter
      ) {
        return false;
      }

      if (!query) return true;
      return (
        check.email.toLowerCase().includes(query) ||
        check.full_name.toLowerCase().includes(query) ||
        check.whatsapp_number.toLowerCase().includes(query) ||
        check.target_job_role.toLowerCase().includes(query) ||
        check.id.toLowerCase().includes(query)
      );
    });
  }, [checks, emailSearch, checkQuickFilter, feedbackFilter]);

  const selectedOrder = useMemo(() => {
    return (
      filteredOrders.find((o) => o.id === selectedOrderId) ??
      filteredOrders[0] ??
      null
    );
  }, [filteredOrders, selectedOrderId]);

  const selectedCheck = useMemo(() => {
    return (
      filteredChecks.find((c) => c.id === selectedCheckId) ??
      filteredChecks[0] ??
      null
    );
  }, [filteredChecks, selectedCheckId]);

  const handleSignOut = async () => {
    const supabase = createSupabaseBrowserClient();
    await supabase.auth.signOut();
    router.refresh();
  };

  const handleCopy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 2000);
    } catch {
      setError("Could not copy to clipboard in this browser.");
    }
  };

  const handleResumeFileAction = async (
    path: string,
    originalName: string,
    mode: "download" | "preview"
  ) => {
    const actionKey = `${mode}:${path}`;
    setFileActionKey(actionKey);
    setError("");
    try {
      const params = new URLSearchParams({
        path,
        name: originalName,
        mode,
      });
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

  const saveOrderUpdates = async (orderId: string, payload: OrderDraft) => {
    setSavingId(orderId);
    setError("");
    try {
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(orderId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.order) {
        throw new Error(json.error || "Could not update order.");
      }
      const updated: OrderRecord = json.order;
      setOrders((prev) =>
        prev.map((row) => (row.id === orderId ? updated : row))
      );
      setOrderDrafts((prev) => ({
        ...prev,
        [orderId]: {
          payment_status: updated.payment_status,
          order_status: updated.order_status,
          payment_reference: updated.payment_reference ?? "",
          admin_notes: updated.admin_notes ?? "",
        },
      }));
      setSavedNoticeId(orderId);
      window.setTimeout(() => {
        setSavedNoticeId((prev) => (prev === orderId ? null : prev));
      }, 2500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Order update failed.");
    } finally {
      setSavingId(null);
    }
  };

  const saveCheckUpdates = async (checkId: string, payload: CheckDraft) => {
    setSavingId(checkId);
    setError("");
    try {
      const res = await fetch(
        `/api/admin/free-checks/${encodeURIComponent(checkId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const json = await res.json();
      if (!res.ok || !json.check) {
        throw new Error(json.error || "Could not update submission.");
      }
      const updated = json.check;
      setChecks((prev) =>
        prev.map((row) =>
          row.id === checkId
            ? {
                ...updated,
                email_submission_count: row.email_submission_count,
              }
            : row
        )
      );
      setCheckDrafts((prev) => ({
        ...prev,
        [checkId]: {
          feedback_status: updated.feedback_status,
          admin_notes: updated.admin_notes ?? "",
        },
      }));
      setSavedNoticeId(checkId);
      window.setTimeout(() => {
        setSavedNoticeId((prev) => (prev === checkId ? null : prev));
      }, 2500);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Free check update failed."
      );
    } finally {
      setSavingId(null);
    }
  };

  const handleExportCsv = () => {
    const dateStamp = new Date().toISOString().slice(0, 10);
    if (activeTab === "orders") {
      downloadCsvFile(
        `resumehelp-orders-${dateStamp}.csv`,
        [
          "Order ID",
          "Submitted At",
          "Full Name",
          "Email",
          "WhatsApp",
          "College",
          "Degree",
          "Graduation Year",
          "Career Status",
          "Target Role",
          "Plan",
          "Add-ons",
          "Total Amount (INR)",
          "Payment Status",
          "Payment Reference",
          "Paid At",
          "Order Status",
          "Resume File",
          "Admin Notes",
        ],
        filteredOrders.map((o) => [
          o.id,
          o.created_at,
          o.full_name,
          o.email,
          o.whatsapp_number,
          o.college_university,
          o.degree_specialisation,
          o.graduation_year ?? "Other",
          o.career_status,
          o.target_job_role,
          getPlanLabel(o.selected_plan),
          getAddonLabels(o.addons).join("; "),
          o.total_amount,
          o.payment_status,
          o.payment_reference ?? "",
          o.paid_at ?? "",
          o.order_status,
          o.resume_original_name,
          o.admin_notes ?? "",
        ])
      );
    } else {
      downloadCsvFile(
        `resumehelp-free-checks-${dateStamp}.csv`,
        [
          "Submission ID",
          "Submitted At",
          "Full Name",
          "Email",
          "Submissions For Email",
          "WhatsApp",
          "Target Role",
          "Feedback Status",
          "Resume File",
          "Additional Notes",
          "Admin Notes",
        ],
        filteredChecks.map((c) => [
          c.id,
          c.created_at,
          c.full_name,
          c.email,
          c.email_submission_count,
          c.whatsapp_number,
          c.target_job_role,
          c.feedback_status,
          c.resume_original_name,
          c.additional_notes ?? "",
          c.admin_notes ?? "",
        ])
      );
    }
  };

  const resetOrderFilters = () => {
    setOrderSearch("");
    setOrderQuickFilter("all");
    setPaymentFilter("all");
    setOrderFilter("all");
    setPlanFilter("all");
    setOrderSort("newest");
  };

  const resetCheckFilters = () => {
    setEmailSearch("");
    setCheckQuickFilter("all");
    setFeedbackFilter("all");
  };

  const hasActiveOrderFilters =
    Boolean(orderSearch.trim()) ||
    orderQuickFilter !== "all" ||
    paymentFilter !== "all" ||
    orderFilter !== "all" ||
    planFilter !== "all" ||
    orderSort !== "newest";

  const hasActiveCheckFilters =
    Boolean(emailSearch.trim()) ||
    checkQuickFilter !== "all" ||
    feedbackFilter !== "all";

  const getOrderDirty = (order: OrderRecord, draft: OrderDraft): boolean => {
    return (
      draft.payment_status !== order.payment_status ||
      draft.order_status !== order.order_status ||
      draft.payment_reference !== (order.payment_reference ?? "") ||
      draft.admin_notes !== (order.admin_notes ?? "")
    );
  };

  const getCheckDirty = (check: FreeCheckRecord, draft: CheckDraft): boolean => {
    return (
      draft.feedback_status !== check.feedback_status ||
      draft.admin_notes !== (check.admin_notes ?? "")
    );
  };

  const activeOrderDraft = selectedOrder
    ? orderDrafts[selectedOrder.id] ?? {
        payment_status: selectedOrder.payment_status,
        order_status: selectedOrder.order_status,
        payment_reference: selectedOrder.payment_reference ?? "",
        admin_notes: selectedOrder.admin_notes ?? "",
      }
    : null;

  const activeCheckDraft = selectedCheck
    ? checkDrafts[selectedCheck.id] ?? {
        feedback_status: selectedCheck.feedback_status,
        admin_notes: selectedCheck.admin_notes ?? "",
      }
    : null;

  return (
    <div className="admin-shell">
      {/* Command Bar */}
      <header className="admin-commandbar card">
        <div className="admin-commandbar__identity">
          <div className="admin-commandbar__title-row">
            <h1>Operations Workspace</h1>
            <span className="admin-live-badge">Admin</span>
          </div>
          <p className="admin-commandbar__meta">
            <span>{adminEmail}</span>
            {lastSyncedAt && (
              <span>• Synced {formatCompactDate(lastSyncedAt)}</span>
            )}
          </p>
        </div>

        <div className="admin-commandbar__actions">
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            disabled={
              loading ||
              (activeTab === "orders"
                ? filteredOrders.length === 0
                : filteredChecks.length === 0)
            }
            onClick={handleExportCsv}
          >
            Export CSV
          </button>
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            disabled={loading}
            onClick={fetchData}
          >
            {loading ? "Syncing..." : "Refresh"}
          </button>
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={handleSignOut}
          >
            Sign Out
          </button>
        </div>
      </header>

      {/* KPI Strip */}
      <div className="admin-kpi-grid" aria-label="Key metrics">
        <button
          type="button"
          className="admin-kpi-card admin-kpi-card--accent"
          onClick={() => {
            setActiveTab("orders");
            setOrderQuickFilter("ready_to_work");
            setMobileDetailOpen(false);
          }}
        >
          <span className="admin-kpi-card__label">Paid Revenue</span>
          <strong className="admin-kpi-card__value">
            {formatRupees(stats.paidRevenue)}
          </strong>
          <span className="admin-kpi-card__sub">
            {stats.paidCount} paid {stats.paidCount === 1 ? "order" : "orders"}
          </span>
        </button>

        <button
          type="button"
          className="admin-kpi-card admin-kpi-card--warning"
          onClick={() => {
            setActiveTab("orders");
            setOrderQuickFilter("needs_payment");
            setMobileDetailOpen(false);
          }}
        >
          <span className="admin-kpi-card__label">Awaiting Payment</span>
          <strong className="admin-kpi-card__value">
            {formatRupees(stats.pendingRevenue)}
          </strong>
          <span className="admin-kpi-card__sub">
            {stats.pendingPaymentCount} pending UPI{" "}
            {stats.pendingPaymentCount === 1 ? "order" : "orders"}
          </span>
        </button>

        <button
          type="button"
          className="admin-kpi-card admin-kpi-card--primary"
          onClick={() => {
            setActiveTab("orders");
            setOrderQuickFilter("ready_to_work");
            setMobileDetailOpen(false);
          }}
        >
          <span className="admin-kpi-card__label">Active Paid Work</span>
          <strong className="admin-kpi-card__value">
            {stats.activeWorkCount}
          </strong>
          <span className="admin-kpi-card__sub">
            {stats.completedOrdersCount} completed total
          </span>
        </button>

        <button
          type="button"
          className="admin-kpi-card"
          onClick={() => {
            setActiveTab("free-checks");
            setCheckQuickFilter("pending_review");
            setMobileDetailOpen(false);
          }}
        >
          <span className="admin-kpi-card__label">Free Checks Pending</span>
          <strong className="admin-kpi-card__value">
            {stats.pendingChecksCount}
          </strong>
          <span className="admin-kpi-card__sub">
            {stats.totalChecks} total submissions
          </span>
        </button>
      </div>

      {/* Main Navigation Tabs */}
      <div className="admin-tabs-row">
        <div className="admin-tabs" role="tablist" aria-label="Workspace views">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "orders"}
            className={`admin-tab${activeTab === "orders" ? " is-active" : ""}`}
            onClick={() => {
              setActiveTab("orders");
              setMobileDetailOpen(false);
            }}
          >
            <span>Paid Orders</span>
            <span className="admin-tab__count">{stats.totalOrders}</span>
            {stats.pendingPaymentCount > 0 && (
              <span className="admin-tab__alert" title="Pending payment">
                {stats.pendingPaymentCount} unpaid
              </span>
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "free-checks"}
            className={`admin-tab${
              activeTab === "free-checks" ? " is-active" : ""
            }`}
            onClick={() => {
              setActiveTab("free-checks");
              setMobileDetailOpen(false);
            }}
          >
            <span>Free Resume Checks</span>
            <span className="admin-tab__count">{stats.totalChecks}</span>
            {stats.pendingChecksCount > 0 && (
              <span className="admin-tab__alert" title="Needs feedback">
                {stats.pendingChecksCount} pending
              </span>
            )}
          </button>
        </div>
      </div>

      {error && (
        <div className="form-error-banner" role="alert">
          <span>{error}</span>
          <button
            type="button"
            className="admin-error-dismiss"
            onClick={() => setError("")}
            aria-label="Dismiss error"
          >
            Dismiss
          </button>
        </div>
      )}

      {activeTab === "orders" ? (
        <>
          {/* Orders Toolbar */}
          <div className="card admin-toolbar">
            <div className="admin-chips" role="group" aria-label="Order queues">
              {(
                [
                  { id: "all", label: `All (${orders.length})` },
                  {
                    id: "needs_payment",
                    label: `Needs Payment (${stats.pendingPaymentCount})`,
                  },
                  {
                    id: "ready_to_work",
                    label: `Paid & Active (${stats.activeWorkCount})`,
                  },
                  { id: "in_progress", label: "In Progress" },
                  {
                    id: "completed",
                    label: `Completed (${stats.completedOrdersCount})`,
                  },
                  { id: "closed", label: "Cancelled / Refunded" },
                ] as const
              ).map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  className={`admin-chip${
                    orderQuickFilter === chip.id ? " is-active" : ""
                  }`}
                  onClick={() => setOrderQuickFilter(chip.id)}
                >
                  {chip.label}
                </button>
              ))}
            </div>

            <div className="admin-filters admin-filters--orders">
              <div className="field">
                <label htmlFor="admin-order-search" className="field__label">
                  Search Orders
                </label>
                <input
                  id="admin-order-search"
                  type="search"
                  className="field__input"
                  placeholder="Name, email, WhatsApp, role, college, UTR..."
                  value={orderSearch}
                  onChange={(e) => setOrderSearch(e.target.value)}
                />
              </div>

              <div className="field">
                <label htmlFor="admin-payment-filter" className="field__label">
                  Payment
                </label>
                <select
                  id="admin-payment-filter"
                  className="field__select"
                  value={paymentFilter}
                  onChange={(e) => setPaymentFilter(e.target.value)}
                >
                  <option value="all">All</option>
                  {PAYMENT_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {LABEL_MAP[s]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor="admin-order-filter" className="field__label">
                  Work Status
                </label>
                <select
                  id="admin-order-filter"
                  className="field__select"
                  value={orderFilter}
                  onChange={(e) => setOrderFilter(e.target.value)}
                >
                  <option value="all">All</option>
                  {ORDER_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {LABEL_MAP[s]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor="admin-plan-filter" className="field__label">
                  Plan
                </label>
                <select
                  id="admin-plan-filter"
                  className="field__select"
                  value={planFilter}
                  onChange={(e) => setPlanFilter(e.target.value)}
                >
                  <option value="all">All Plans</option>
                  <option value="standard">Student Standard</option>
                  <option value="premium">Student Premium</option>
                </select>
              </div>

              <div className="field">
                <label htmlFor="admin-order-sort" className="field__label">
                  Sort
                </label>
                <select
                  id="admin-order-sort"
                  className="field__select"
                  value={orderSort}
                  onChange={(e) =>
                    setOrderSort(e.target.value as OrderSortMode)
                  }
                >
                  <option value="newest">Newest First</option>
                  <option value="unpaid_first">Pending Payment First</option>
                  <option value="highest_amount">Highest Amount</option>
                  <option value="oldest">Oldest First</option>
                </select>
              </div>
            </div>

            {hasActiveOrderFilters && (
              <div className="admin-toolbar__footer">
                <span className="field__hint">
                  Showing {filteredOrders.length} of {orders.length} orders
                </span>
                <button
                  type="button"
                  className="admin-link-btn"
                  onClick={resetOrderFilters}
                >
                  Clear all filters
                </button>
              </div>
            )}
          </div>

          {loading && orders.length === 0 ? (
            <div className="card admin-empty-card">
              <p>Loading paid orders...</p>
            </div>
          ) : filteredOrders.length === 0 ? (
            <div className="card admin-empty-card">
              <h3>No matching orders</h3>
              <p className="field__hint">
                Try clearing filters or refreshing to pull the latest
                submissions.
              </p>
              {hasActiveOrderFilters && (
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={resetOrderFilters}
                >
                  Reset Filters
                </button>
              )}
            </div>
          ) : (
            <div
              className={`admin-workspace${
                mobileDetailOpen ? " is-detail-open" : ""
              }`}
            >
              {/* Left Queue Column */}
              <div className="admin-queue" aria-label="Orders queue">
                {filteredOrders.map((order) => {
                  const isSelected = selectedOrder?.id === order.id;
                  const draft = orderDrafts[order.id];
                  const isDirty = draft ? getOrderDirty(order, draft) : false;
                  const addonLabels = getAddonLabels(order.addons);

                  return (
                    <button
                      key={order.id}
                      type="button"
                      className={`admin-queue-item${
                        isSelected ? " is-selected" : ""
                      }`}
                      onClick={() => {
                        setSelectedOrderId(order.id);
                        setMessageTemplate(
                          order.payment_status === "paid"
                            ? order.selected_plan === "premium" &&
                              order.order_status === "new"
                              ? "call"
                              : "delivery"
                            : "payment"
                        );
                        setMobileDetailOpen(true);
                      }}
                    >
                      <div className="admin-queue-item__top">
                        <div className="admin-queue-item__person">
                          <span className="admin-avatar" aria-hidden="true">
                            {getInitials(order.full_name)}
                          </span>
                          <div className="admin-queue-item__titles">
                            <strong>{order.full_name}</strong>
                            <span>
                              {order.target_job_role} • #{getShortId(order.id)}
                            </span>
                          </div>
                        </div>

                        <div className="admin-queue-item__amount">
                          <strong>{formatRupees(order.total_amount)}</strong>
                          <span>{formatCompactDate(order.created_at)}</span>
                        </div>
                      </div>

                      <div className="admin-queue-item__bottom">
                        <div className="admin-queue-item__pills">
                          <span
                            className={`status-pill status-pill--${order.payment_status}`}
                          >
                            {LABEL_MAP[order.payment_status] ??
                              order.payment_status}
                          </span>
                          <span
                            className={`status-pill status-pill--${order.order_status}`}
                          >
                            {LABEL_MAP[order.order_status] ??
                              order.order_status}
                          </span>
                          <span className="status-pill status-pill--neutral">
                            {order.selected_plan === "premium"
                              ? "Premium"
                              : "Standard"}
                            {addonLabels.length > 0
                              ? ` +${addonLabels.length}`
                              : ""}
                          </span>
                        </div>

                        {isDirty && (
                          <span className="admin-unsaved-dot">Unsaved</span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Right Inspector Column */}
              {selectedOrder && activeOrderDraft && (
                <aside
                  className="admin-inspector card"
                  aria-label="Order details and actions"
                >
                  <div className="admin-mobile-back">
                    <button
                      type="button"
                      className="btn btn--secondary btn--sm"
                      onClick={() => setMobileDetailOpen(false)}
                    >
                      ← Back to Orders Queue
                    </button>
                  </div>

                  {/* Inspector Header */}
                  <div className="admin-inspector__header">
                    <div className="admin-inspector__title">
                      <span
                        className="admin-avatar admin-avatar--lg"
                        aria-hidden="true"
                      >
                        {getInitials(selectedOrder.full_name)}
                      </span>
                      <div>
                        <h2>{selectedOrder.full_name}</h2>
                        <p className="field__hint">
                          Order #{getShortId(selectedOrder.id)} •{" "}
                          {formatDateTime(selectedOrder.created_at)}
                        </p>
                      </div>
                    </div>

                    <div className="admin-inspector__badges">
                      <span className="status-pill status-pill--amount">
                        {formatRupees(selectedOrder.total_amount)}
                      </span>
                      <span
                        className={`status-pill status-pill--${selectedOrder.payment_status}`}
                      >
                        Pay:{" "}
                        {LABEL_MAP[selectedOrder.payment_status] ??
                          selectedOrder.payment_status}
                      </span>
                      <span
                        className={`status-pill status-pill--${selectedOrder.order_status}`}
                      >
                        Work:{" "}
                        {LABEL_MAP[selectedOrder.order_status] ??
                          selectedOrder.order_status}
                      </span>
                    </div>
                  </div>

                  {/* Quick Workflow Actions */}
                  <div className="admin-quick-bar">
                    <span className="admin-quick-bar__label">
                      Quick Actions:
                    </span>
                    <div className="admin-quick-bar__buttons">
                      {selectedOrder.payment_status === "pending" && (
                        <button
                          type="button"
                          className="btn btn--accent btn--sm"
                          disabled={savingId === selectedOrder.id}
                          onClick={() =>
                            saveOrderUpdates(selectedOrder.id, {
                              ...activeOrderDraft,
                              payment_status: "paid",
                            })
                          }
                        >
                          Mark Payment Paid
                        </button>
                      )}
                      {selectedOrder.payment_status === "paid" &&
                        selectedOrder.order_status === "new" && (
                          <button
                            type="button"
                            className="btn btn--primary btn--sm"
                            disabled={savingId === selectedOrder.id}
                            onClick={() =>
                              saveOrderUpdates(selectedOrder.id, {
                                ...activeOrderDraft,
                                order_status: "in_progress",
                              })
                            }
                          >
                            Start Resume Work
                          </button>
                        )}
                      {selectedOrder.order_status === "in_progress" && (
                        <button
                          type="button"
                          className="btn btn--accent btn--sm"
                          disabled={savingId === selectedOrder.id}
                          onClick={() =>
                            saveOrderUpdates(selectedOrder.id, {
                              ...activeOrderDraft,
                              order_status: "completed",
                            })
                          }
                        >
                          Mark Completed
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn--secondary btn--sm"
                        onClick={() =>
                          handleCopy(`id:${selectedOrder.id}`, selectedOrder.id)
                        }
                      >
                        {copiedKey === `id:${selectedOrder.id}`
                          ? "Order ID Copied"
                          : "Copy Full ID"}
                      </button>
                    </div>
                  </div>

                  {/* Contact & WhatsApp Helper */}
                  <div className="admin-panel-box">
                    <div className="admin-panel-box__head">
                      <h3>Contact &amp; Payment Follow-up</h3>
                      <div className="admin-template-pills">
                        {(
                          [
                            { id: "payment", label: "Payment Ask" },
                            { id: "call", label: "Call Slot" },
                            { id: "delivery", label: "Delivery" },
                          ] as const
                        ).map((tpl) => (
                          <button
                            key={tpl.id}
                            type="button"
                            className={`admin-mini-pill${
                              messageTemplate === tpl.id ? " is-active" : ""
                            }`}
                            onClick={() => setMessageTemplate(tpl.id)}
                          >
                            {tpl.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="admin-contact-grid">
                      <div className="admin-contact-row">
                        <div>
                          <span className="field__hint">WhatsApp</span>
                          <strong>{selectedOrder.whatsapp_number}</strong>
                        </div>
                        <div className="admin-contact-row__actions">
                          <button
                            type="button"
                            className="btn btn--secondary btn--sm"
                            onClick={() =>
                              handleCopy(
                                `wa:${selectedOrder.id}`,
                                selectedOrder.whatsapp_number
                              )
                            }
                          >
                            {copiedKey === `wa:${selectedOrder.id}`
                              ? "Copied"
                              : "Copy"}
                          </button>
                          <a
                            href={buildWhatsAppUrl(
                              selectedOrder.whatsapp_number,
                              buildOrderMessage(selectedOrder, messageTemplate)
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn btn--accent btn--sm"
                          >
                            Message on WhatsApp
                          </a>
                        </div>
                      </div>

                      <div className="admin-contact-row">
                        <div>
                          <span className="field__hint">Email</span>
                          <strong>{selectedOrder.email}</strong>
                        </div>
                        <div className="admin-contact-row__actions">
                          <button
                            type="button"
                            className="btn btn--secondary btn--sm"
                            onClick={() =>
                              handleCopy(
                                `email:${selectedOrder.id}`,
                                selectedOrder.email
                              )
                            }
                          >
                            {copiedKey === `email:${selectedOrder.id}`
                              ? "Copied"
                              : "Copy"}
                          </button>
                          <a
                            href={`mailto:${selectedOrder.email}?subject=${encodeURIComponent(
                              `ResumeHelp Order #${getShortId(selectedOrder.id)}`
                            )}`}
                            className="btn btn--secondary btn--sm"
                          >
                            Email
                          </a>
                        </div>
                      </div>
                    </div>

                    <div className="admin-message-preview">
                      <p>
                        {buildOrderMessage(selectedOrder, messageTemplate)}
                      </p>
                      <button
                        type="button"
                        className="admin-link-btn"
                        onClick={() =>
                          handleCopy(
                            `msg:${selectedOrder.id}`,
                            buildOrderMessage(selectedOrder, messageTemplate)
                          )
                        }
                      >
                        {copiedKey === `msg:${selectedOrder.id}`
                          ? "Message copied"
                          : "Copy WhatsApp message"}
                      </button>
                    </div>
                  </div>

                  <ResumeFileBox
                    filePath={selectedOrder.resume_file_path}
                    originalName={selectedOrder.resume_original_name}
                    sizeBytes={selectedOrder.resume_size_bytes}
                    fileActionKey={fileActionKey}
                    onAction={handleResumeFileAction}
                  />

                  {/* Order & Candidate Profile Details */}
                  <div className="admin-detail-grid">
                    <div className="admin-detail-item">
                      <span>Selected Plan</span>
                      <strong>
                        {getPlanLabel(selectedOrder.selected_plan)}
                      </strong>
                    </div>
                    <div className="admin-detail-item">
                      <span>Add-ons</span>
                      <strong>
                        {getAddonLabels(selectedOrder.addons).length > 0
                          ? getAddonLabels(selectedOrder.addons).join(", ")
                          : "None"}
                      </strong>
                    </div>
                    <div className="admin-detail-item">
                      <span>Target Job Role</span>
                      <strong>{selectedOrder.target_job_role}</strong>
                    </div>
                    <div className="admin-detail-item">
                      <span>Career Status</span>
                      <strong>{selectedOrder.career_status}</strong>
                    </div>
                    <div className="admin-detail-item">
                      <span>College / University</span>
                      <strong>{selectedOrder.college_university}</strong>
                    </div>
                    <div className="admin-detail-item">
                      <span>Degree &amp; Specialisation</span>
                      <strong>{selectedOrder.degree_specialisation}</strong>
                    </div>
                    <div className="admin-detail-item">
                      <span>Graduation Year</span>
                      <strong>
                        {selectedOrder.graduation_year ?? "Other"}
                      </strong>
                    </div>
                    <div className="admin-detail-item">
                      <span>Paid At</span>
                      <strong>{formatDateTime(selectedOrder.paid_at)}</strong>
                    </div>
                  </div>

                  {selectedOrder.additional_requirements && (
                    <div className="notice notice--primary">
                      <strong>Customer Requirements:</strong>
                      <p>{selectedOrder.additional_requirements}</p>
                    </div>
                  )}

                  {/* Editable Update Controls */}
                  <div className="admin-editor-box">
                    <div className="admin-editor-box__head">
                      <h3>Update Order &amp; Payment</h3>
                      {getOrderDirty(selectedOrder, activeOrderDraft) && (
                        <span className="admin-unsaved-pill">
                          Unsaved changes
                        </span>
                      )}
                    </div>

                    <div className="admin-row-card__controls">
                      <div className="field">
                        <label
                          htmlFor="inspector-payment-status"
                          className="field__label"
                        >
                          Payment Status
                        </label>
                        <select
                          id="inspector-payment-status"
                          className="field__select"
                          value={activeOrderDraft.payment_status}
                          onChange={(e) =>
                            setOrderDrafts((prev) => ({
                              ...prev,
                              [selectedOrder.id]: {
                                ...activeOrderDraft,
                                payment_status: e.target.value,
                              },
                            }))
                          }
                        >
                          {PAYMENT_STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {LABEL_MAP[s]}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="field">
                        <label
                          htmlFor="inspector-order-status"
                          className="field__label"
                        >
                          Order Status
                        </label>
                        <select
                          id="inspector-order-status"
                          className="field__select"
                          value={activeOrderDraft.order_status}
                          onChange={(e) =>
                            setOrderDrafts((prev) => ({
                              ...prev,
                              [selectedOrder.id]: {
                                ...activeOrderDraft,
                                order_status: e.target.value,
                              },
                            }))
                          }
                        >
                          {ORDER_STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {LABEL_MAP[s]}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="field">
                        <label
                          htmlFor="inspector-payment-ref"
                          className="field__label"
                        >
                          Payment Reference
                        </label>
                        <input
                          id="inspector-payment-ref"
                          type="text"
                          className="field__input"
                          placeholder="UPI UTR / transaction ref"
                          value={activeOrderDraft.payment_reference}
                          onChange={(e) =>
                            setOrderDrafts((prev) => ({
                              ...prev,
                              [selectedOrder.id]: {
                                ...activeOrderDraft,
                                payment_reference: e.target.value,
                              },
                            }))
                          }
                        />
                      </div>
                    </div>

                    <div className="field">
                      <label
                        htmlFor="inspector-order-notes"
                        className="field__label"
                      >
                        Internal Admin Notes
                      </label>
                      <textarea
                        id="inspector-order-notes"
                        className="field__textarea"
                        placeholder="Call slot notes, UPI confirmation details, revision requests..."
                        value={activeOrderDraft.admin_notes}
                        onChange={(e) =>
                          setOrderDrafts((prev) => ({
                            ...prev,
                            [selectedOrder.id]: {
                              ...activeOrderDraft,
                              admin_notes: e.target.value,
                            },
                          }))
                        }
                      />
                    </div>

                    <div className="admin-editor-box__actions">
                      <button
                        type="button"
                        className="btn btn--primary"
                        disabled={savingId === selectedOrder.id}
                        onClick={() =>
                          saveOrderUpdates(selectedOrder.id, activeOrderDraft)
                        }
                      >
                        {savingId === selectedOrder.id
                          ? "Saving..."
                          : "Save Changes"}
                      </button>

                      {getOrderDirty(selectedOrder, activeOrderDraft) && (
                        <button
                          type="button"
                          className="btn btn--secondary btn--sm"
                          disabled={savingId === selectedOrder.id}
                          onClick={() =>
                            setOrderDrafts((prev) => ({
                              ...prev,
                              [selectedOrder.id]: {
                                payment_status: selectedOrder.payment_status,
                                order_status: selectedOrder.order_status,
                                payment_reference:
                                  selectedOrder.payment_reference ?? "",
                                admin_notes: selectedOrder.admin_notes ?? "",
                              },
                            }))
                          }
                        >
                          Reset
                        </button>
                      )}

                      {savedNoticeId === selectedOrder.id && (
                        <span className="badge badge--accent">
                          Saved to Supabase
                        </span>
                      )}
                    </div>
                  </div>
                </aside>
              )}
            </div>
          )}
        </>
      ) : (
        <>
          {/* Free Checks Toolbar */}
          <div className="card admin-toolbar">
            <div
              className="admin-chips"
              role="group"
              aria-label="Free check queues"
            >
              {(
                [
                  { id: "all", label: `All (${checks.length})` },
                  {
                    id: "pending_review",
                    label: `New (${stats.checkNewCount})`,
                  },
                  {
                    id: "in_progress",
                    label: `In Progress (${stats.checkInProgressCount})`,
                  },
                  {
                    id: "completed",
                    label: `Completed (${stats.checkCompletedCount})`,
                  },
                  {
                    id: "duplicates",
                    label: `Duplicate Emails (${stats.duplicateChecksCount})`,
                  },
                ] as const
              ).map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  className={`admin-chip${
                    checkQuickFilter === chip.id ? " is-active" : ""
                  }`}
                  onClick={() => setCheckQuickFilter(chip.id)}
                >
                  {chip.label}
                </button>
              ))}
            </div>

            <div className="admin-filters admin-filters--checks">
              <div className="field">
                <label htmlFor="admin-check-search" className="field__label">
                  Search Free Checks
                </label>
                <input
                  id="admin-check-search"
                  type="search"
                  className="field__input"
                  placeholder="Search email, name, WhatsApp, or target role..."
                  value={emailSearch}
                  onChange={(e) => setEmailSearch(e.target.value)}
                />
              </div>

              <div className="field">
                <label htmlFor="admin-feedback-filter" className="field__label">
                  Feedback Status
                </label>
                <select
                  id="admin-feedback-filter"
                  className="field__select"
                  value={feedbackFilter}
                  onChange={(e) => setFeedbackFilter(e.target.value)}
                >
                  <option value="all">All</option>
                  {FEEDBACK_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {LABEL_MAP[s]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {hasActiveCheckFilters && (
              <div className="admin-toolbar__footer">
                <span className="field__hint">
                  Showing {filteredChecks.length} of {checks.length} submissions
                </span>
                <button
                  type="button"
                  className="admin-link-btn"
                  onClick={resetCheckFilters}
                >
                  Clear all filters
                </button>
              </div>
            )}
          </div>

          {loading && checks.length === 0 ? (
            <div className="card admin-empty-card">
              <p>Loading free resume checks...</p>
            </div>
          ) : filteredChecks.length === 0 ? (
            <div className="card admin-empty-card">
              <h3>No matching free check submissions</h3>
              <p className="field__hint">
                Try clearing filters or refreshing to pull the latest
                submissions.
              </p>
              {hasActiveCheckFilters && (
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={resetCheckFilters}
                >
                  Reset Filters
                </button>
              )}
            </div>
          ) : (
            <div
              className={`admin-workspace${
                mobileDetailOpen ? " is-detail-open" : ""
              }`}
            >
              {/* Left Queue Column */}
              <div className="admin-queue" aria-label="Free checks queue">
                {filteredChecks.map((check) => {
                  const isSelected = selectedCheck?.id === check.id;
                  const draft = checkDrafts[check.id];
                  const isDirty = draft ? getCheckDirty(check, draft) : false;
                  const isDuplicate = check.email_submission_count > 1;

                  return (
                    <button
                      key={check.id}
                      type="button"
                      className={`admin-queue-item${
                        isSelected ? " is-selected" : ""
                      }`}
                      onClick={() => {
                        setSelectedCheckId(check.id);
                        setMobileDetailOpen(true);
                      }}
                    >
                      <div className="admin-queue-item__top">
                        <div className="admin-queue-item__person">
                          <span className="admin-avatar" aria-hidden="true">
                            {getInitials(check.full_name)}
                          </span>
                          <div className="admin-queue-item__titles">
                            <strong>{check.full_name}</strong>
                            <span>
                              {check.target_job_role} • #{getShortId(check.id)}
                            </span>
                          </div>
                        </div>

                        <div className="admin-queue-item__amount">
                          <span>{formatCompactDate(check.created_at)}</span>
                        </div>
                      </div>

                      <div className="admin-queue-item__bottom">
                        <div className="admin-queue-item__pills">
                          <span
                            className={`status-pill status-pill--${check.feedback_status}`}
                          >
                            {LABEL_MAP[check.feedback_status] ??
                              check.feedback_status}
                          </span>
                          {isDuplicate && (
                            <span className="status-pill status-pill--duplicate">
                              Repeat Email (×{check.email_submission_count})
                            </span>
                          )}
                        </div>

                        {isDirty && (
                          <span className="admin-unsaved-dot">Unsaved</span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Right Inspector Column */}
              {selectedCheck && activeCheckDraft && (
                <aside
                  className="admin-inspector card"
                  aria-label="Free check details and actions"
                >
                  <div className="admin-mobile-back">
                    <button
                      type="button"
                      className="btn btn--secondary btn--sm"
                      onClick={() => setMobileDetailOpen(false)}
                    >
                      ← Back to Free Checks Queue
                    </button>
                  </div>

                  <div className="admin-inspector__header">
                    <div className="admin-inspector__title">
                      <span
                        className="admin-avatar admin-avatar--lg"
                        aria-hidden="true"
                      >
                        {getInitials(selectedCheck.full_name)}
                      </span>
                      <div>
                        <h2>{selectedCheck.full_name}</h2>
                        <p className="field__hint">
                          Submission #{getShortId(selectedCheck.id)} •{" "}
                          {formatDateTime(selectedCheck.created_at)}
                        </p>
                      </div>
                    </div>

                    <div className="admin-inspector__badges">
                      {selectedCheck.email_submission_count > 1 && (
                        <span className="status-pill status-pill--duplicate">
                          Repeat Email (×{selectedCheck.email_submission_count})
                        </span>
                      )}
                      <span
                        className={`status-pill status-pill--${selectedCheck.feedback_status}`}
                      >
                        Feedback:{" "}
                        {LABEL_MAP[selectedCheck.feedback_status] ??
                          selectedCheck.feedback_status}
                      </span>
                    </div>
                  </div>

                  {selectedCheck.email_submission_count > 1 && (
                    <div className="form-error-banner" role="note">
                      Repeat submission detected: {selectedCheck.email} has{" "}
                      {selectedCheck.email_submission_count} free check entries.
                      Policy is one free check per person.
                    </div>
                  )}

                  {/* Quick Workflow Bar */}
                  <div className="admin-quick-bar">
                    <span className="admin-quick-bar__label">
                      Quick Actions:
                    </span>
                    <div className="admin-quick-bar__buttons">
                      {selectedCheck.feedback_status === "new" && (
                        <button
                          type="button"
                          className="btn btn--primary btn--sm"
                          disabled={savingId === selectedCheck.id}
                          onClick={() =>
                            saveCheckUpdates(selectedCheck.id, {
                              ...activeCheckDraft,
                              feedback_status: "in_progress",
                            })
                          }
                        >
                          Start Review
                        </button>
                      )}
                      {selectedCheck.feedback_status !== "completed" && (
                        <button
                          type="button"
                          className="btn btn--accent btn--sm"
                          disabled={savingId === selectedCheck.id}
                          onClick={() =>
                            saveCheckUpdates(selectedCheck.id, {
                              ...activeCheckDraft,
                              feedback_status: "completed",
                            })
                          }
                        >
                          Mark Feedback Sent
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn--secondary btn--sm"
                        onClick={() =>
                          handleCopy(`id:${selectedCheck.id}`, selectedCheck.id)
                        }
                      >
                        {copiedKey === `id:${selectedCheck.id}`
                          ? "ID Copied"
                          : "Copy Full ID"}
                      </button>
                    </div>
                  </div>

                  {/* Contact Box */}
                  <div className="admin-panel-box">
                    <div className="admin-panel-box__head">
                      <h3>Send Feedback</h3>
                    </div>

                    <div className="admin-contact-grid">
                      <div className="admin-contact-row">
                        <div>
                          <span className="field__hint">WhatsApp</span>
                          <strong>{selectedCheck.whatsapp_number}</strong>
                        </div>
                        <div className="admin-contact-row__actions">
                          <button
                            type="button"
                            className="btn btn--secondary btn--sm"
                            onClick={() =>
                              handleCopy(
                                `wa:${selectedCheck.id}`,
                                selectedCheck.whatsapp_number
                              )
                            }
                          >
                            {copiedKey === `wa:${selectedCheck.id}`
                              ? "Copied"
                              : "Copy"}
                          </button>
                          <a
                            href={buildWhatsAppUrl(
                              selectedCheck.whatsapp_number,
                              buildCheckMessage(selectedCheck)
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn btn--accent btn--sm"
                          >
                            Message on WhatsApp
                          </a>
                        </div>
                      </div>

                      <div className="admin-contact-row">
                        <div>
                          <span className="field__hint">Email</span>
                          <strong>{selectedCheck.email}</strong>
                        </div>
                        <div className="admin-contact-row__actions">
                          <button
                            type="button"
                            className="btn btn--secondary btn--sm"
                            onClick={() =>
                              handleCopy(
                                `email:${selectedCheck.id}`,
                                selectedCheck.email
                              )
                            }
                          >
                            {copiedKey === `email:${selectedCheck.id}`
                              ? "Copied"
                              : "Copy"}
                          </button>
                          <a
                            href={`mailto:${selectedCheck.email}?subject=${encodeURIComponent(
                              `ResumeHelp Free Check Feedback — ${selectedCheck.target_job_role}`
                            )}`}
                            className="btn btn--secondary btn--sm"
                          >
                            Email
                          </a>
                        </div>
                      </div>
                    </div>
                  </div>

                  <ResumeFileBox
                    filePath={selectedCheck.resume_file_path}
                    originalName={selectedCheck.resume_original_name}
                    sizeBytes={selectedCheck.resume_size_bytes}
                    fileActionKey={fileActionKey}
                    onAction={handleResumeFileAction}
                  />

                  <div className="admin-detail-grid">
                    <div className="admin-detail-item">
                      <span>Target Job Role</span>
                      <strong>{selectedCheck.target_job_role}</strong>
                    </div>
                    <div className="admin-detail-item">
                      <span>Consents</span>
                      <strong>
                        {selectedCheck.information_consent &&
                        selectedCheck.privacy_consent
                          ? "Info & Privacy Verified"
                          : "Incomplete"}
                      </strong>
                    </div>
                  </div>

                  {selectedCheck.additional_notes && (
                    <div className="notice notice--primary">
                      <strong>Candidate Notes:</strong>
                      <p>{selectedCheck.additional_notes}</p>
                    </div>
                  )}

                  {/* Editable Controls */}
                  <div className="admin-editor-box">
                    <div className="admin-editor-box__head">
                      <h3>Update Feedback Status</h3>
                      {getCheckDirty(selectedCheck, activeCheckDraft) && (
                        <span className="admin-unsaved-pill">
                          Unsaved changes
                        </span>
                      )}
                    </div>

                    <div className="field">
                      <label
                        htmlFor="inspector-feedback-status"
                        className="field__label"
                      >
                        Feedback Status
                      </label>
                      <select
                        id="inspector-feedback-status"
                        className="field__select"
                        value={activeCheckDraft.feedback_status}
                        onChange={(e) =>
                          setCheckDrafts((prev) => ({
                            ...prev,
                            [selectedCheck.id]: {
                              ...activeCheckDraft,
                              feedback_status: e.target.value,
                            },
                          }))
                        }
                      >
                        {FEEDBACK_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {LABEL_MAP[s]}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="field">
                      <label
                        htmlFor="inspector-check-notes"
                        className="field__label"
                      >
                        Internal Admin Notes / Review Points
                      </label>
                      <textarea
                        id="inspector-check-notes"
                        className="field__textarea"
                        placeholder="5-point review notes or follow-up details..."
                        value={activeCheckDraft.admin_notes}
                        onChange={(e) =>
                          setCheckDrafts((prev) => ({
                            ...prev,
                            [selectedCheck.id]: {
                              ...activeCheckDraft,
                              admin_notes: e.target.value,
                            },
                          }))
                        }
                      />
                    </div>

                    <div className="admin-editor-box__actions">
                      <button
                        type="button"
                        className="btn btn--primary"
                        disabled={savingId === selectedCheck.id}
                        onClick={() =>
                          saveCheckUpdates(selectedCheck.id, activeCheckDraft)
                        }
                      >
                        {savingId === selectedCheck.id
                          ? "Saving..."
                          : "Save Changes"}
                      </button>

                      {getCheckDirty(selectedCheck, activeCheckDraft) && (
                        <button
                          type="button"
                          className="btn btn--secondary btn--sm"
                          disabled={savingId === selectedCheck.id}
                          onClick={() =>
                            setCheckDrafts((prev) => ({
                              ...prev,
                              [selectedCheck.id]: {
                                feedback_status: selectedCheck.feedback_status,
                                admin_notes: selectedCheck.admin_notes ?? "",
                              },
                            }))
                          }
                        >
                          Reset
                        </button>
                      )}

                      {savedNoticeId === selectedCheck.id && (
                        <span className="badge badge--accent">
                          Saved to Supabase
                        </span>
                      )}
                    </div>
                  </div>
                </aside>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
