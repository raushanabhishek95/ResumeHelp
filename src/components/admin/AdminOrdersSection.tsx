"use client";

import { useMemo, useState } from "react";
import {
  buildOrderMessage,
  buildWhatsAppUrl,
  downloadCsvFile,
  formatCompactDate,
  formatDateTime,
  getHoursSince,
  getInitials,
  getShortId,
  isOrderSlaUrgent,
  STATUS_LABELS,
  type OrderDraft,
  type OrderMessageTemplate,
  type OrderRecord,
} from "@/lib/admin-types";
import { formatFileSize } from "@/lib/file-validation";
import {
  formatPaiseAsRupees,
  formatRupees,
  getAddonLabels,
  getPlanLabel,
  normalizePlanId,
} from "@/lib/pricing";
import { ORDER_STATUSES } from "@/lib/validation";

type OrderQueueTab =
  | "all"
  | "ready_to_work"
  | "premium_calls"
  | "urgent_sla"
  | "needs_payment"
  | "completed"
  | "closed";

type OrderSortMode = "newest" | "urgent_first" | "highest_amount" | "oldest";

interface AdminOrdersSectionProps {
  orders: OrderRecord[];
  selectedOrderId: string | null;
  onSelectOrder: (id: string | null) => void;
  initialQuickTab?: string;
  onOrderUpdated: (updated: OrderRecord) => void;
  onResumeAction: (
    path: string,
    name: string,
    mode: "download" | "preview"
  ) => void;
  fileActionKey: string | null;
  onError: (msg: string) => void;
}

export function AdminOrdersSection({
  orders,
  selectedOrderId,
  onSelectOrder,
  initialQuickTab,
  onOrderUpdated,
  onResumeAction,
  fileActionKey,
  onError,
}: AdminOrdersSectionProps) {
  const [search, setSearch] = useState("");
  const [quickTab, setQuickTab] = useState<OrderQueueTab>(
    (initialQuickTab as OrderQueueTab) || "all"
  );
  const [paymentFilter, setPaymentFilter] = useState("all");
  const [orderStatusFilter, setOrderStatusFilter] = useState("all");
  const [planFilter, setPlanFilter] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sortMode, setSortMode] = useState<OrderSortMode>("newest");

  const [drafts, setDrafts] = useState<Record<string, OrderDraft>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [reconcilingId, setReconcilingId] = useState<string | null>(null);
  const [manualPaymentIdInput, setManualPaymentIdInput] = useState("");
  const [noticeText, setNoticeText] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [messageTemplate, setMessageTemplate] =
    useState<OrderMessageTemplate>("call");

  const counts = useMemo(() => {
    let activePaid = 0;
    let premiumCalls = 0;
    let urgentSla = 0;
    let unpaid = 0;
    let completed = 0;
    let closed = 0;

    for (const o of orders) {
      if (
        o.payment_status === "paid" &&
        (o.order_status === "new" || o.order_status === "in_progress")
      ) {
        activePaid += 1;
        if (normalizePlanId(o.selected_plan) === "premium" && o.order_status === "new") {
          premiumCalls += 1;
        }
      }
      if (isOrderSlaUrgent(o)) urgentSla += 1;
      if (o.payment_status === "pending" && o.order_status !== "cancelled") {
        unpaid += 1;
      }
      if (o.order_status === "completed") completed += 1;
      if (
        o.order_status === "cancelled" ||
        o.payment_status === "refunded" ||
        o.payment_status === "failed"
      ) {
        closed += 1;
      }
    }
    return { activePaid, premiumCalls, urgentSla, unpaid, completed, closed };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    const fromTs = dateFrom ? new Date(`${dateFrom}T00:00:00`).getTime() : null;
    const toTs = dateTo ? new Date(`${dateTo}T23:59:59`).getTime() : null;

    const list = orders.filter((o) => {
      if (quickTab === "ready_to_work") {
        if (
          o.payment_status !== "paid" ||
          (o.order_status !== "new" && o.order_status !== "in_progress")
        ) {
          return false;
        }
      } else if (quickTab === "premium_calls") {
        if (
          o.payment_status !== "paid" ||
          o.selected_plan !== "premium" ||
          o.order_status !== "new"
        ) {
          return false;
        }
      } else if (quickTab === "urgent_sla") {
        if (!isOrderSlaUrgent(o)) return false;
      } else if (quickTab === "needs_payment") {
        if (o.payment_status !== "pending" || o.order_status === "cancelled") {
          return false;
        }
      } else if (quickTab === "completed") {
        if (o.order_status !== "completed") return false;
      } else if (quickTab === "closed") {
        if (
          o.order_status !== "cancelled" &&
          o.payment_status !== "refunded" &&
          o.payment_status !== "failed"
        ) {
          return false;
        }
      }

      if (paymentFilter !== "all" && o.payment_status !== paymentFilter) {
        return false;
      }
      if (orderStatusFilter !== "all" && o.order_status !== orderStatusFilter) {
        return false;
      }
      if (planFilter !== "all" && !o.selected_plan.toLowerCase().includes(planFilter)) {
        return false;
      }

      const createdTs = new Date(o.created_at).getTime();
      if (fromTs !== null && createdTs < fromTs) return false;
      if (toTs !== null && createdTs > toTs) return false;

      if (!q) return true;
      return (
        o.id.toLowerCase().includes(q) ||
        o.full_name.toLowerCase().includes(q) ||
        o.email.toLowerCase().includes(q) ||
        o.whatsapp_number.toLowerCase().includes(q) ||
        o.target_job_role.toLowerCase().includes(q) ||
        o.college_university.toLowerCase().includes(q) ||
        (o.payment_reference ?? "").toLowerCase().includes(q)
      );
    });

    const sorted = [...list];
    if (sortMode === "oldest") {
      sorted.sort(
        (a, b) =>
          new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
      );
    } else if (sortMode === "highest_amount") {
      sorted.sort((a, b) => b.total_amount - a.total_amount);
    } else if (sortMode === "urgent_first") {
      sorted.sort((a, b) => {
        const aUrgent = isOrderSlaUrgent(a) ? 0 : a.payment_status === "paid" && a.order_status !== "completed" ? 1 : 2;
        const bUrgent = isOrderSlaUrgent(b) ? 0 : b.payment_status === "paid" && b.order_status !== "completed" ? 1 : 2;
        if (aUrgent !== bUrgent) return aUrgent - bUrgent;
        return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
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
    search,
    quickTab,
    paymentFilter,
    orderStatusFilter,
    planFilter,
    dateFrom,
    dateTo,
    sortMode,
  ]);

  const selectedOrder = useMemo(
    () => filteredOrders.find((o) => o.id === selectedOrderId) ?? null,
    [filteredOrders, selectedOrderId]
  );

  const activeDraft: OrderDraft | null = selectedOrder
    ? drafts[selectedOrder.id] ?? {
        order_status: selectedOrder.order_status,
        payment_status: selectedOrder.payment_status,
        payment_reference: selectedOrder.payment_reference ?? "",
        admin_notes: selectedOrder.admin_notes ?? "",
      }
    : null;

  const isDirty = Boolean(
    selectedOrder &&
      activeDraft &&
      (activeDraft.order_status !== selectedOrder.order_status ||
        activeDraft.payment_status !== selectedOrder.payment_status ||
        activeDraft.payment_reference !== (selectedOrder.payment_reference ?? "") ||
        activeDraft.admin_notes !== (selectedOrder.admin_notes ?? ""))
  );

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((p) => (p === key ? null : p)), 1800);
    } catch {
      onError("Clipboard copy failed in this browser.");
    }
  };

  const handleSaveOrder = async (
    orderId: string,
    payload: Partial<OrderDraft>
  ) => {
    setSavingId(orderId);
    setNoticeText(null);
    onError("");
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
      onOrderUpdated(updated);
      setDrafts((prev) => ({
        ...prev,
        [orderId]: {
          order_status: updated.order_status,
          payment_status: updated.payment_status,
          payment_reference: updated.payment_reference ?? "",
          admin_notes: updated.admin_notes ?? "",
        },
      }));
      setNoticeText("Saved changes to Supabase.");
    } catch (err) {
      onError(err instanceof Error ? err.message : "Order update failed.");
    } finally {
      setSavingId(null);
    }
  };

  const handleReconcileRazorpay = async (orderId: string) => {
    setReconcilingId(orderId);
    setNoticeText(null);
    onError("");
    try {
      const res = await fetch(
        `/api/admin/orders/${encodeURIComponent(orderId)}/reconcile`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            manualPaymentIdInput.trim()
              ? { razorpay_payment_id: manualPaymentIdInput.trim() }
              : {}
          ),
        }
      );
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Razorpay verification failed.");
      }
      if (json.order) {
        onOrderUpdated(json.order);
        setDrafts((prev) => ({
          ...prev,
          [orderId]: {
            order_status: json.order.order_status,
            payment_status: json.order.payment_status,
            payment_reference: json.order.payment_reference ?? "",
            admin_notes: json.order.admin_notes ?? "",
          },
        }));
      }
      setManualPaymentIdInput("");
      setNoticeText(json.message || "Synced with Razorpay.");
    } catch (err) {
      onError(
        err instanceof Error ? err.message : "Razorpay verification failed."
      );
    } finally {
      setReconcilingId(null);
    }
  };

  const handleExportCsv = () => {
    const stamp = new Date().toISOString().slice(0, 10);
    downloadCsvFile(
      `resumehelp-orders-${stamp}.csv`,
      [
        "Order ID",
        "Created At",
        "Name",
        "Email",
        "WhatsApp",
        "College",
        "Degree",
        "Grad Year",
        "Career Status",
        "Target Role",
        "Plan",
        "Add-ons",
        "Amount (INR)",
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
  };

  const clearFilters = () => {
    setSearch("");
    setQuickTab("all");
    setPaymentFilter("all");
    setOrderStatusFilter("all");
    setPlanFilter("all");
    setDateFrom("");
    setDateTo("");
    setSortMode("newest");
  };

  return (
    <div className="rh-section-stack">
      {/* Queue Chips & Filter Bar */}
      <div className="rh-card rh-filter-panel">
        <div className="rh-chips-bar">
          {(
            [
              { id: "all", label: `All (${orders.length})` },
              { id: "ready_to_work", label: `Paid & Active (${counts.activePaid})` },
              { id: "premium_calls", label: `Call Queue (${counts.premiumCalls})` },
              { id: "urgent_sla", label: `>48h SLA (${counts.urgentSla})` },
              { id: "needs_payment", label: `Pending Pay (${counts.unpaid})` },
              { id: "completed", label: `Completed (${counts.completed})` },
              { id: "closed", label: `Closed / Refunded (${counts.closed})` },
            ] as const
          ).map((chip) => (
            <button
              key={chip.id}
              type="button"
              className={`rh-chip${quickTab === chip.id ? " is-active" : ""}`}
              onClick={() => setQuickTab(chip.id)}
            >
              {chip.label}
            </button>
          ))}
        </div>

        <div className="rh-filter-grid">
          <div className="field">
            <label htmlFor="rh-order-search" className="field__label">
              Search
            </label>
            <input
              id="rh-order-search"
              type="search"
              className="field__input"
              placeholder="Name, email, order ID, role, payment ref..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="rh-order-pay" className="field__label">
              Payment
            </label>
            <select
              id="rh-order-pay"
              className="field__select"
              value={paymentFilter}
              onChange={(e) => setPaymentFilter(e.target.value)}
            >
              <option value="all">All</option>
              <option value="paid">Paid</option>
              <option value="pending">Pending</option>
              <option value="failed">Failed</option>
              <option value="refunded">Refunded</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor="rh-order-status" className="field__label">
              Work Status
            </label>
            <select
              id="rh-order-status"
              className="field__select"
              value={orderStatusFilter}
              onChange={(e) => setOrderStatusFilter(e.target.value)}
            >
              <option value="all">All</option>
              {ORDER_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABELS[s]}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="rh-order-plan" className="field__label">
              Plan
            </label>
            <select
              id="rh-order-plan"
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
            <label htmlFor="rh-order-from" className="field__label">
              From Date
            </label>
            <input
              id="rh-order-from"
              type="date"
              className="field__input"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="rh-order-to" className="field__label">
              To Date
            </label>
            <input
              id="rh-order-to"
              type="date"
              className="field__input"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="rh-order-sort" className="field__label">
              Sort
            </label>
            <select
              id="rh-order-sort"
              className="field__select"
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as OrderSortMode)}
            >
              <option value="newest">Newest First</option>
              <option value="urgent_first">SLA Urgent First</option>
              <option value="highest_amount">Highest Amount</option>
              <option value="oldest">Oldest First</option>
            </select>
          </div>
        </div>

        <div className="rh-filter-footer">
          <span className="rh-muted">
            Showing {filteredOrders.length} of {orders.length} orders
          </span>
          <div className="rh-inline-actions">
            <button
              type="button"
              className="rh-text-btn"
              onClick={clearFilters}
            >
              Reset Filters
            </button>
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              disabled={filteredOrders.length === 0}
              onClick={handleExportCsv}
            >
              Export Filtered CSV
            </button>
          </div>
        </div>
      </div>

      {/* Main Table + Inspector Split */}
      <div className={`rh-master-detail${selectedOrder ? " has-drawer" : ""}`}>
        <div className="rh-card rh-table-card">
          {filteredOrders.length === 0 ? (
            <div className="rh-empty-state">
              <h3>No matching orders</h3>
              <p className="rh-muted">
                Adjust search criteria or clear active filters.
              </p>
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
                    <th>Payment</th>
                    <th>Fulfillment</th>
                    <th>Submitted</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredOrders.map((order) => {
                    const isSelected = selectedOrder?.id === order.id;
                    const urgent = isOrderSlaUrgent(order);
                    const addons = getAddonLabels(order.addons);
                    return (
                      <tr
                        key={order.id}
                        className={isSelected ? "is-selected" : undefined}
                        onClick={() => {
                          onSelectOrder(order.id);
                          setNoticeText(null);
                          setMessageTemplate(
                            order.payment_status === "paid"
                              ? order.selected_plan
                                  .toLowerCase()
                                  .includes("premium") &&
                                order.order_status === "new"
                                ? "call"
                                : "delivery"
                              : "payment"
                          );
                        }}
                      >
                        <td className="rh-mono">
                          #{getShortId(order.id)}
                          {urgent && (
                            <span className="rh-priority-flag" title="48h+ since payment">
                              SLA
                            </span>
                          )}
                        </td>
                        <td>
                          <div className="rh-table-person">
                            <strong>{order.full_name}</strong>
                            <span>{order.email}</span>
                          </div>
                        </td>
                        <td>
                          <div className="rh-table-person">
                            <strong>
                              {order.selected_plan
                                .toLowerCase()
                                .includes("premium")
                                ? "Premium"
                                : "Standard"}
                            </strong>
                            <span>
                              {addons.length > 0 ? `+${addons.length} add-on` : "Base plan"}
                            </span>
                          </div>
                        </td>
                        <td className="rh-mono">
                          <strong>{formatRupees(order.total_amount)}</strong>
                        </td>
                        <td>
                          <span
                            className={`status-pill status-pill--${order.payment_status}`}
                          >
                            {STATUS_LABELS[order.payment_status] ??
                              order.payment_status}
                          </span>
                        </td>
                        <td>
                          <span
                            className={`status-pill status-pill--${order.order_status}`}
                          >
                            {STATUS_LABELS[order.order_status] ??
                              order.order_status}
                          </span>
                        </td>
                        <td className="rh-muted rh-nowrap">
                          {formatCompactDate(order.created_at)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Order Inspector Drawer */}
        {selectedOrder && activeDraft && (
          <aside className="rh-card rh-drawer" aria-label="Order Inspector">
            <div className="rh-drawer__head">
              <div className="rh-drawer__identity">
                <span className="rh-avatar">{getInitials(selectedOrder.full_name)}</span>
                <div>
                  <h2>{selectedOrder.full_name}</h2>
                  <p className="rh-muted">
                    Order #{getShortId(selectedOrder.id)} ·{" "}
                    {formatDateTime(selectedOrder.created_at)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() => onSelectOrder(null)}
              >
                Close
              </button>
            </div>

            {noticeText && (
              <div className="rh-inline-success" role="status">
                {noticeText}
              </div>
            )}

            <div className="rh-drawer__badges">
              <span className="status-pill status-pill--amount">
                {formatRupees(selectedOrder.total_amount)}
              </span>
              {selectedOrder.referral_code && (
                <span className="status-pill status-pill--paid">
                  Ref: {selectedOrder.referral_code} (-
                  {formatPaiseAsRupees(selectedOrder.referral_discount_paise ?? 0)})
                </span>
              )}
              <span
                className={`status-pill status-pill--${selectedOrder.payment_status}`}
              >
                Pay: {STATUS_LABELS[selectedOrder.payment_status] ?? selectedOrder.payment_status}
              </span>
              <span
                className={`status-pill status-pill--${selectedOrder.order_status}`}
              >
                Work: {STATUS_LABELS[selectedOrder.order_status] ?? selectedOrder.order_status}
              </span>
              {isOrderSlaUrgent(selectedOrder) && (
                <span className="status-pill status-pill--failed">
                  Urgent ({getHoursSince(selectedOrder.paid_at ?? selectedOrder.created_at)}h elapsed)
                </span>
              )}
            </div>

            {/* Quick Workflow Buttons */}
            <div className="rh-drawer__section">
              <h3>Workflow Actions</h3>
              <div className="rh-inline-actions">
                {selectedOrder.payment_status === "paid" &&
                  selectedOrder.order_status === "new" && (
                    <button
                      type="button"
                      className="btn btn--primary btn--sm"
                      disabled={savingId === selectedOrder.id}
                      onClick={() =>
                        handleSaveOrder(selectedOrder.id, {
                          order_status: "in_progress",
                        })
                      }
                    >
                      Start Work
                    </button>
                  )}
                {selectedOrder.order_status === "in_progress" && (
                  <button
                    type="button"
                    className="btn btn--accent btn--sm"
                    disabled={savingId === selectedOrder.id}
                    onClick={() =>
                      handleSaveOrder(selectedOrder.id, {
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
                  onClick={() => handleCopy(`id:${selectedOrder.id}`, selectedOrder.id)}
                >
                  {copiedKey === `id:${selectedOrder.id}` ? "Copied ID" : "Copy Full UUID"}
                </button>
              </div>
            </div>

            {/* Server-Side Razorpay Verification Box */}
            <div className="rh-drawer__section rh-security-box">
              <div className="rh-section-title-row">
                <h3>Razorpay Payment Verification</h3>
                <span className="rh-muted">Server-verified only</span>
              </div>
              <p className="rh-muted">
                Reference:{" "}
                <strong className="rh-mono">
                  {selectedOrder.payment_reference || "None yet"}
                </strong>
                {selectedOrder.paid_at && (
                  <> · Paid {formatDateTime(selectedOrder.paid_at)}</>
                )}
              </p>

              {selectedOrder.payment_status !== "paid" && (
                <div className="rh-reconcile-row">
                  <input
                    type="text"
                    className="field__input"
                    placeholder="Optional pay_... ID (if no order ref)"
                    value={manualPaymentIdInput}
                    onChange={(e) => setManualPaymentIdInput(e.target.value)}
                  />
                  <button
                    type="button"
                    className="btn btn--accent btn--sm"
                    disabled={reconcilingId === selectedOrder.id}
                    onClick={() => handleReconcileRazorpay(selectedOrder.id)}
                  >
                    {reconcilingId === selectedOrder.id
                      ? "Checking Razorpay..."
                      : "Verify with Razorpay"}
                  </button>
                </div>
              )}
            </div>

            {/* Resume File */}
            <div className="rh-drawer__section">
              <h3>Submitted Resume</h3>
              <div className="rh-file-pill">
                <div>
                  <strong>{selectedOrder.resume_original_name}</strong>
                  <span>{formatFileSize(selectedOrder.resume_size_bytes)}</span>
                </div>
                <div className="rh-inline-actions">
                  {selectedOrder.resume_file_path.toLowerCase().endsWith(".pdf") && (
                    <button
                      type="button"
                      className="btn btn--secondary btn--sm"
                      disabled={fileActionKey === `preview:${selectedOrder.resume_file_path}`}
                      onClick={() =>
                        onResumeAction(
                          selectedOrder.resume_file_path,
                          selectedOrder.resume_original_name,
                          "preview"
                        )
                      }
                    >
                      Preview
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn--primary btn--sm"
                    disabled={fileActionKey === `download:${selectedOrder.resume_file_path}`}
                    onClick={() =>
                      onResumeAction(
                        selectedOrder.resume_file_path,
                        selectedOrder.resume_original_name,
                        "download"
                      )
                    }
                  >
                    Download
                  </button>
                </div>
              </div>
            </div>

            {/* Customer & Education Metadata */}
            <div className="rh-drawer__section">
              <h3>Candidate &amp; Order Details</h3>
              <div className="rh-kv-grid">
                <div>
                  <span>Plan</span>
                  <strong>{getPlanLabel(selectedOrder.selected_plan)}</strong>
                </div>
                <div>
                  <span>Add-ons</span>
                  <strong>
                    {getAddonLabels(selectedOrder.addons).join(", ") || "None"}
                  </strong>
                </div>
                <div>
                  <span>Target Role</span>
                  <strong>{selectedOrder.target_job_role}</strong>
                </div>
                <div>
                  <span>Career Status</span>
                  <strong>{selectedOrder.career_status}</strong>
                </div>
                <div>
                  <span>College</span>
                  <strong>{selectedOrder.college_university}</strong>
                </div>
                <div>
                  <span>Degree &amp; Year</span>
                  <strong>
                    {selectedOrder.degree_specialisation} (
                    {selectedOrder.graduation_year ?? "Other"})
                  </strong>
                </div>
                <div>
                  <span>WhatsApp</span>
                  <strong>{selectedOrder.whatsapp_number}</strong>
                </div>
                <div>
                  <span>Email</span>
                  <strong>{selectedOrder.email}</strong>
                </div>
              </div>

              {selectedOrder.additional_requirements && (
                <div className="rh-note-callout">
                  <strong>Additional Requirements:</strong>
                  <p>{selectedOrder.additional_requirements}</p>
                </div>
              )}
            </div>

            {/* WhatsApp Quick Communication */}
            <div className="rh-drawer__section">
              <div className="rh-section-title-row">
                <h3>Customer Follow-Up</h3>
                <div className="rh-mini-tabs">
                  {(
                    [
                      { id: "call", label: "Call Slot" },
                      { id: "delivery", label: "Delivery" },
                      { id: "revision", label: "Revision" },
                      { id: "payment", label: "Payment" },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      className={`rh-mini-tab${
                        messageTemplate === t.id ? " is-active" : ""
                      }`}
                      onClick={() => setMessageTemplate(t.id)}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>
              <p className="rh-message-box">
                {buildOrderMessage(selectedOrder, messageTemplate)}
              </p>
              <div className="rh-inline-actions">
                <a
                  href={buildWhatsAppUrl(
                    selectedOrder.whatsapp_number,
                    buildOrderMessage(selectedOrder, messageTemplate)
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn--accent btn--sm"
                >
                  Open WhatsApp
                </a>
                <a
                  href={`mailto:${selectedOrder.email}?subject=${encodeURIComponent(
                    `ResumeHelp Order #${getShortId(selectedOrder.id)}`
                  )}`}
                  className="btn btn--secondary btn--sm"
                >
                  Email Customer
                </a>
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={() =>
                    handleCopy(
                      `msg:${selectedOrder.id}`,
                      buildOrderMessage(selectedOrder, messageTemplate)
                    )
                  }
                >
                  {copiedKey === `msg:${selectedOrder.id}` ? "Copied" : "Copy Message"}
                </button>
              </div>
            </div>

            {/* Update Form (Fulfillment + Refund/Cancel + Notes) */}
            <div className="rh-drawer__section">
              <h3>Update Status &amp; Internal Notes</h3>
              <div className="rh-two-col">
                <div className="field">
                  <label htmlFor="rh-edit-work" className="field__label">
                    Order Status
                  </label>
                  <select
                    id="rh-edit-work"
                    className="field__select"
                    value={activeDraft.order_status}
                    onChange={(e) =>
                      setDrafts((p) => ({
                        ...p,
                        [selectedOrder.id]: {
                          ...activeDraft,
                          order_status: e.target.value,
                        },
                      }))
                    }
                  >
                    {ORDER_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {STATUS_LABELS[s]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field">
                  <label htmlFor="rh-edit-pay-status" className="field__label">
                    Payment Record
                  </label>
                  <select
                    id="rh-edit-pay-status"
                    className="field__select"
                    value={activeDraft.payment_status}
                    onChange={(e) =>
                      setDrafts((p) => ({
                        ...p,
                        [selectedOrder.id]: {
                          ...activeDraft,
                          payment_status: e.target.value,
                        },
                      }))
                    }
                  >
                    {selectedOrder.payment_status === "paid" ? (
                      <>
                        <option value="paid">Paid (Razorpay Verified)</option>
                        <option value="refunded">Refunded</option>
                      </>
                    ) : selectedOrder.payment_status === "refunded" ? (
                      <option value="refunded">Refunded</option>
                    ) : (
                      <>
                        <option value="pending">Pending</option>
                        <option value="failed">Failed</option>
                      </>
                    )}
                  </select>
                </div>
              </div>

              <div className="field">
                <label htmlFor="rh-edit-notes" className="field__label">
                  Admin Notes
                </label>
                <textarea
                  id="rh-edit-notes"
                  className="field__textarea"
                  placeholder="Call slot date/time, revision summary, refund notes..."
                  value={activeDraft.admin_notes}
                  onChange={(e) =>
                    setDrafts((p) => ({
                      ...p,
                      [selectedOrder.id]: {
                        ...activeDraft,
                        admin_notes: e.target.value,
                      },
                    }))
                  }
                />
              </div>

              <div className="rh-inline-actions">
                <button
                  type="button"
                  className="btn btn--primary btn--sm"
                  disabled={savingId === selectedOrder.id || !isDirty}
                  onClick={() =>
                    handleSaveOrder(selectedOrder.id, {
                      order_status: activeDraft.order_status,
                      ...(activeDraft.payment_status !== selectedOrder.payment_status
                        ? { payment_status: activeDraft.payment_status }
                        : {}),
                      admin_notes: activeDraft.admin_notes,
                    })
                  }
                >
                  {savingId === selectedOrder.id ? "Saving..." : "Save Changes"}
                </button>
                {isDirty && (
                  <button
                    type="button"
                    className="btn btn--secondary btn--sm"
                    onClick={() =>
                      setDrafts((p) => ({
                        ...p,
                        [selectedOrder.id]: {
                          order_status: selectedOrder.order_status,
                          payment_status: selectedOrder.payment_status,
                          payment_reference: selectedOrder.payment_reference ?? "",
                          admin_notes: selectedOrder.admin_notes ?? "",
                        },
                      }))
                    }
                  >
                    Discard
                  </button>
                )}
              </div>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
