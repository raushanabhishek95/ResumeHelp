"use client";

import { useMemo, useState } from "react";
import {
  formatDateTime,
  getShortId,
  type AdminReferralPayoutRow,
  type AdminReferralsPayload,
} from "@/lib/admin-types";
import { formatPaiseAsRupees } from "@/lib/pricing";

type ReferralSubTab = "payouts" | "profiles" | "commissions" | "ledger";

interface AdminReferralsSectionProps {
  referrals: AdminReferralsPayload | null;
  loadError?: string;
  onRefresh: () => Promise<void>;
  onError: (msg: string) => void;
}

const TX_LABELS: Record<string, string> = {
  COMMISSION_CREDIT: "Credit",
  COMMISSION_REVERSAL: "Reversal",
  WITHDRAWAL_RESERVE: "Reserve",
  WITHDRAWAL_RELEASE: "Release",
  WITHDRAWAL_PAID: "Paid Out",
};

export function AdminReferralsSection({
  referrals,
  loadError = "",
  onRefresh,
  onError,
}: AdminReferralsSectionProps) {
  const [subTab, setSubTab] = useState<ReferralSubTab>("payouts");
  const [search, setSearch] = useState("");
  const [payoutFilter, setPayoutFilter] = useState<string>("all");

  const [selectedPayout, setSelectedPayout] =
    useState<AdminReferralPayoutRow | null>(null);
  const [utrInput, setUtrInput] = useState("");
  const [reasonInput, setReasonInput] = useState("");
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [reconcilingCommissions, setReconcilingCommissions] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const summary = useMemo(() => {
    const profiles = referrals?.profiles ?? [];
    const commissions = referrals?.commissions ?? [];
    const payouts = referrals?.payoutRequests ?? [];

    const availableLiabilityPaise = profiles.reduce(
      (sum, p) => sum + Math.max(0, p.available_balance_paise),
      0
    );
    const pendingPayouts = payouts.filter((p) => p.status === "requested");
    const pendingPayoutPaise = pendingPayouts.reduce(
      (sum, p) => sum + p.amount_paise,
      0
    );
    const activeCommissionsCount = commissions.filter(
      (c) => c.status === "available"
    ).length;
    const reversedCommissionsCount = commissions.filter(
      (c) => c.status === "reversed"
    ).length;

    return {
      profilesCount: profiles.length,
      availableLiabilityPaise,
      pendingPayoutsCount: pendingPayouts.length,
      pendingPayoutPaise,
      activeCommissionsCount,
      reversedCommissionsCount,
    };
  }, [referrals]);

  const query = search.trim().toLowerCase();

  const filteredPayouts = useMemo(() => {
    return (referrals?.payoutRequests ?? []).filter((p) => {
      if (payoutFilter !== "all" && p.status !== payoutFilter) return false;
      if (!query) return true;
      return (
        p.referrer_email.toLowerCase().includes(query) ||
        p.referrer_code.toLowerCase().includes(query) ||
        p.upi_id.toLowerCase().includes(query) ||
        (p.transaction_reference ?? "").toLowerCase().includes(query)
      );
    });
  }, [referrals, payoutFilter, query]);

  const filteredProfiles = useMemo(() => {
    return (referrals?.profiles ?? []).filter((p) => {
      if (!query) return true;
      return (
        p.email.toLowerCase().includes(query) ||
        p.referral_code.toLowerCase().includes(query) ||
        (p.upi_id ?? "").toLowerCase().includes(query)
      );
    });
  }, [referrals, query]);

  const filteredCommissions = useMemo(() => {
    return (referrals?.commissions ?? []).filter((c) => {
      if (!query) return true;
      return (
        c.referrer_email.toLowerCase().includes(query) ||
        c.referrer_code.toLowerCase().includes(query) ||
        c.customer_name.toLowerCase().includes(query) ||
        c.customer_email.toLowerCase().includes(query) ||
        c.order_id.toLowerCase().includes(query)
      );
    });
  }, [referrals, query]);

  const filteredTransactions = useMemo(() => {
    return (referrals?.transactions ?? []).filter((tx) => {
      if (!query) return true;
      return (
        tx.referrer_email.toLowerCase().includes(query) ||
        tx.referrer_code.toLowerCase().includes(query) ||
        tx.description.toLowerCase().includes(query) ||
        tx.transaction_type.toLowerCase().includes(query)
      );
    });
  }, [referrals, query]);

  const handleOpenPayout = (row: AdminReferralPayoutRow) => {
    setSelectedPayout(row);
    setUtrInput(row.transaction_reference ?? "");
    setReasonInput(row.admin_notes ?? "");
    setNotice(null);
    onError("");
  };

  const handleProcessPayout = async (action: "paid" | "rejected") => {
    if (!selectedPayout || processingId) return;
    onError("");
    setNotice(null);

    if (action === "paid" && !utrInput.trim()) {
      onError("Enter the UPI transaction reference / UTR before marking paid.");
      return;
    }
    if (action === "rejected" && !reasonInput.trim()) {
      onError("Enter a rejection reason before rejecting this payout.");
      return;
    }

    setProcessingId(selectedPayout.id);
    try {
      const res = await fetch(
        `/api/admin/referrals/payouts/${encodeURIComponent(selectedPayout.id)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action,
            transaction_reference: utrInput.trim(),
            admin_notes: reasonInput.trim(),
          }),
        }
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error || "Failed to process payout request.");
      }

      setNotice(json.message || "Payout request updated.");
      setSelectedPayout(null);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Payout action failed.");
    } finally {
      setProcessingId(null);
    }
  };

  const handleReconcileMissing = async () => {
    if (reconcilingCommissions) return;
    setReconcilingCommissions(true);
    setNotice(null);
    onError("");
    try {
      const res = await fetch("/api/admin/referrals/reconcile-commissions", {
        method: "POST",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error || "Commission recovery failed.");
      }
      setNotice(json.message || "Missing commission check complete.");
      await onRefresh();
    } catch (err) {
      onError(
        err instanceof Error ? err.message : "Could not recover commissions."
      );
    } finally {
      setReconcilingCommissions(false);
    }
  };

  if (!referrals) {
    if (loadError) {
      return (
        <div className="rh-card">
          <h2>Could Not Load Referrals &amp; Payouts</h2>
          <p className="rh-muted" style={{ marginTop: "0.4rem" }}>
            {loadError}
          </p>
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            style={{ marginTop: "0.875rem" }}
            onClick={() => void onRefresh()}
          >
            Retry
          </button>
        </div>
      );
    }
    return (
      <div className="rh-card rh-empty-state">
        <p className="rh-muted">Loading referrals and payout ledger...</p>
      </div>
    );
  }

  if (referrals.migrationPending) {
    return (
      <div className="rh-card">
        <h2>Referral Database Migration Pending</h2>
        <p className="rh-muted" style={{ marginTop: "0.5rem" }}>
          The referral tables (`referral_profiles`, `referral_commissions`,
          `referral_payout_requests`, `wallet_transactions`) are not yet present
          in Supabase. Execute <code>supabase/migrations/001_referral_system.sql</code>{" "}
          in Supabase SQL Editor to activate Referral &amp; Payout management.
        </p>
      </div>
    );
  }

  return (
    <div className="rh-section-stack">
      <div className="rh-kpi-grid rh-kpi-grid--4">
        <div className="rh-kpi-card">
          <span className="rh-kpi-label">Pending UPI Payouts</span>
          <strong className="rh-kpi-value rh-kpi-value--warning">
            {summary.pendingPayoutsCount}
          </strong>
          <span className="rh-kpi-meta">
            Total pending: {formatPaiseAsRupees(summary.pendingPayoutPaise)}
          </span>
        </div>

        <div className="rh-kpi-card">
          <span className="rh-kpi-label">Available Wallet Liability</span>
          <strong className="rh-kpi-value rh-kpi-value--primary">
            {formatPaiseAsRupees(summary.availableLiabilityPaise)}
          </strong>
          <span className="rh-kpi-meta">Across {summary.profilesCount} referrers</span>
        </div>

        <div className="rh-kpi-card">
          <span className="rh-kpi-label">Verified Commissions</span>
          <strong className="rh-kpi-value rh-kpi-value--accent">
            {summary.activeCommissionsCount}
          </strong>
          <span className="rh-kpi-meta">
            {summary.reversedCommissionsCount} reversed on refunds
          </span>
        </div>

        <div className="rh-kpi-card">
          <span className="rh-kpi-label">Commission Sync</span>
          <strong className="rh-kpi-value">
            {referrals.missingCommissionOrdersCount}
          </strong>
          <span className="rh-kpi-meta">
            Paid referred orders awaiting sync
          </span>
        </div>
      </div>

      {notice && (
        <div className="rh-inline-success" role="status">
          {notice}
        </div>
      )}

      <div className="rh-subtabs-bar">
        <div className="rh-subtabs" role="tablist" aria-label="Referral Views">
          {(
            [
              {
                id: "payouts",
                label: `Payout Requests (${referrals.payoutRequests.length})`,
              },
              {
                id: "profiles",
                label: `Referrers (${referrals.profiles.length})`,
              },
              {
                id: "commissions",
                label: `Commissions (${referrals.commissions.length})`,
              },
              {
                id: "ledger",
                label: `Wallet Ledger (${referrals.transactions.length})`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={subTab === tab.id}
              className={`rh-subtab${subTab === tab.id ? " is-active" : ""}`}
              onClick={() => {
                setSubTab(tab.id);
                setSelectedPayout(null);
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="rh-inline-actions">
          <input
            type="search"
            className="field__input"
            style={{ width: "16rem", minHeight: "38px" }}
            placeholder="Search email, code, UPI, UTR..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            disabled={reconcilingCommissions}
            onClick={handleReconcileMissing}
          >
            {reconcilingCommissions
              ? "Syncing..."
              : "Sync Missing Commissions"}
          </button>
        </div>
      </div>

      {subTab === "payouts" && (
        <div
          className={`rh-master-detail${selectedPayout ? " has-drawer" : ""}`}
        >
          <div className="rh-card rh-table-card">
            <div className="rh-card__head">
              <div>
                <h2>UPI Withdrawal Requests</h2>
                <p className="rh-muted">
                  Verify UPI payment manually, then mark paid with UTR or reject
                  to release balance.
                </p>
              </div>
              <select
                className="field__select"
                style={{ width: "auto", minHeight: "36px" }}
                value={payoutFilter}
                onChange={(e) => setPayoutFilter(e.target.value)}
                aria-label="Filter payout status"
              >
                <option value="all">All statuses</option>
                <option value="requested">Pending (Requested)</option>
                <option value="paid">Paid</option>
                <option value="rejected">Rejected</option>
              </select>
            </div>

            {filteredPayouts.length === 0 ? (
              <div className="rh-empty-state">
                <p className="rh-muted">No payout requests match this view.</p>
              </div>
            ) : (
              <div className="rh-table-scroll">
                <table className="rh-table">
                  <thead>
                    <tr>
                      <th>Referrer</th>
                      <th>UPI ID</th>
                      <th>Amount</th>
                      <th>Status</th>
                      <th>UTR / Notes</th>
                      <th>Requested</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredPayouts.map((req) => (
                      <tr
                        key={req.id}
                        className={
                          selectedPayout?.id === req.id ? "is-selected" : ""
                        }
                        onClick={() => handleOpenPayout(req)}
                      >
                        <td>
                          <div className="rh-table-person">
                            <strong>{req.referrer_code}</strong>
                            <span>{req.referrer_email}</span>
                          </div>
                        </td>
                        <td className="rh-mono">{req.upi_id}</td>
                        <td className="rh-mono">
                          <strong>{formatPaiseAsRupees(req.amount_paise)}</strong>
                        </td>
                        <td>
                          <span
                            className={`status-pill ${
                              req.status === "paid"
                                ? "status-pill--paid"
                                : req.status === "rejected"
                                ? "status-pill--failed"
                                : "status-pill--pending"
                            }`}
                          >
                            {req.status === "paid"
                              ? "Paid"
                              : req.status === "rejected"
                              ? "Rejected"
                              : "Pending"}
                          </span>
                        </td>
                        <td>
                          {req.transaction_reference ? (
                            <span className="rh-mono">
                              {req.transaction_reference}
                            </span>
                          ) : (
                            <span className="rh-muted">
                              {req.admin_notes || "—"}
                            </span>
                          )}
                        </td>
                        <td className="rh-muted rh-nowrap">
                          {formatDateTime(req.created_at)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {selectedPayout && (
            <aside className="rh-card rh-drawer" aria-label="Process Payout">
              <div className="rh-drawer__head">
                <div>
                  <h2>Payout #{getShortId(selectedPayout.id)}</h2>
                  <p className="rh-muted">
                    {selectedPayout.referrer_code} ·{" "}
                    {selectedPayout.referrer_email}
                  </p>
                </div>
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={() => setSelectedPayout(null)}
                >
                  Close
                </button>
              </div>

              <div className="rh-drawer__badges">
                <span className="status-pill status-pill--amount">
                  {formatPaiseAsRupees(selectedPayout.amount_paise)}
                </span>
                <span
                  className={`status-pill ${
                    selectedPayout.status === "paid"
                      ? "status-pill--paid"
                      : selectedPayout.status === "rejected"
                      ? "status-pill--failed"
                      : "status-pill--pending"
                  }`}
                >
                  {selectedPayout.status}
                </span>
              </div>

              <div className="rh-drawer__section">
                <p>
                  <strong>UPI ID:</strong>{" "}
                  <span className="rh-mono">{selectedPayout.upi_id}</span>
                </p>
                <p>
                  <strong>Requested:</strong>{" "}
                  {formatDateTime(selectedPayout.created_at)}
                </p>
                {selectedPayout.processed_at && (
                  <p>
                    <strong>Processed:</strong>{" "}
                    {formatDateTime(selectedPayout.processed_at)}
                  </p>
                )}
              </div>

              {selectedPayout.status === "requested" ? (
                <div className="rh-drawer__section">
                  <div className="field">
                    <label htmlFor="admin-payout-utr" className="field__label">
                      UPI Transaction Reference / UTR (Required to Mark Paid)
                    </label>
                    <input
                      id="admin-payout-utr"
                      type="text"
                      className="field__input"
                      placeholder="e.g. UTR 435219801234"
                      value={utrInput}
                      disabled={processingId === selectedPayout.id}
                      onChange={(e) => setUtrInput(e.target.value)}
                    />
                  </div>

                  <div className="field">
                    <label
                      htmlFor="admin-payout-reason"
                      className="field__label"
                    >
                      Admin Notes / Rejection Reason (Required to Reject)
                    </label>
                    <textarea
                      id="admin-payout-reason"
                      className="field__textarea"
                      placeholder="Optional note when paying, or mandatory reason when rejecting..."
                      value={reasonInput}
                      disabled={processingId === selectedPayout.id}
                      onChange={(e) => setReasonInput(e.target.value)}
                    />
                  </div>

                  <div className="rh-inline-actions">
                    <button
                      type="button"
                      className="btn btn--primary btn--sm"
                      disabled={processingId === selectedPayout.id}
                      onClick={() => handleProcessPayout("paid")}
                    >
                      {processingId === selectedPayout.id
                        ? "Processing..."
                        : "Mark Paid"}
                    </button>
                    <button
                      type="button"
                      className="btn btn--danger btn--sm"
                      disabled={processingId === selectedPayout.id}
                      onClick={() => handleProcessPayout("rejected")}
                    >
                      Reject &amp; Release
                    </button>
                  </div>
                </div>
              ) : (
                <div className="rh-drawer__section">
                  <p>
                    <strong>UTR / Ref:</strong>{" "}
                    {selectedPayout.transaction_reference ?? "—"}
                  </p>
                  <p>
                    <strong>Admin Notes:</strong>{" "}
                    {selectedPayout.admin_notes ?? "—"}
                  </p>
                </div>
              )}
            </aside>
          )}
        </div>
      )}

      {subTab === "profiles" && (
        <div className="rh-card rh-table-card">
          <div className="rh-card__head">
            <div>
              <h2>Referral Profiles &amp; Wallet Balances</h2>
              <p className="rh-muted">
                All balances computed from append-only wallet transactions
              </p>
            </div>
          </div>
          {filteredProfiles.length === 0 ? (
            <div className="rh-empty-state">
              <p className="rh-muted">No referral profiles match this search.</p>
            </div>
          ) : (
            <div className="rh-table-scroll">
              <table className="rh-table">
                <thead>
                  <tr>
                    <th>Referrer</th>
                    <th>Code</th>
                    <th>Saved UPI</th>
                    <th>Success / Rev</th>
                    <th>Available</th>
                    <th>Reserved</th>
                    <th>Paid Out</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredProfiles.map((p) => (
                    <tr key={p.user_id}>
                      <td>
                        <div className="rh-table-person">
                          <strong>{p.email}</strong>
                          <span>Joined {formatDateTime(p.created_at)}</span>
                        </div>
                      </td>
                      <td className="rh-mono">
                        <strong>{p.referral_code}</strong>
                      </td>
                      <td className="rh-mono">{p.upi_id ?? "Not set"}</td>
                      <td>
                        {p.successful_referrals} / {p.reversed_referrals}
                      </td>
                      <td className="rh-mono">
                        <strong>
                          {formatPaiseAsRupees(p.available_balance_paise)}
                        </strong>
                      </td>
                      <td className="rh-mono">
                        {formatPaiseAsRupees(p.reserved_balance_paise)}
                      </td>
                      <td className="rh-mono">
                        {formatPaiseAsRupees(p.paid_out_paise)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {subTab === "commissions" && (
        <div className="rh-card rh-table-card">
          <div className="rh-card__head">
            <div>
              <h2>Referral Commissions &amp; Reversals</h2>
              <p className="rh-muted">
                Credited automatically on verified capture, reversed on refund
              </p>
            </div>
          </div>
          {filteredCommissions.length === 0 ? (
            <div className="rh-empty-state">
              <p className="rh-muted">No commissions recorded yet.</p>
            </div>
          ) : (
            <div className="rh-table-scroll">
              <table className="rh-table">
                <thead>
                  <tr>
                    <th>Order</th>
                    <th>Referrer</th>
                    <th>Customer</th>
                    <th>Plan &amp; Add-ons</th>
                    <th>Commission</th>
                    <th>Status</th>
                    <th>Timestamps</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredCommissions.map((c) => (
                    <tr key={c.id}>
                      <td className="rh-mono">#{getShortId(c.order_id)}</td>
                      <td>
                        <div className="rh-table-person">
                          <strong>{c.referrer_code}</strong>
                          <span>{c.referrer_email}</span>
                        </div>
                      </td>
                      <td>
                        <div className="rh-table-person">
                          <strong>{c.customer_name}</strong>
                          <span>{c.customer_email}</span>
                        </div>
                      </td>
                      <td>
                        {c.plan_label}
                        {c.addon_labels.length > 0
                          ? ` + ${c.addon_labels.join(", ")}`
                          : ""}
                      </td>
                      <td className="rh-mono">
                        <strong>
                          {formatPaiseAsRupees(c.commission_amount_paise)}
                        </strong>
                      </td>
                      <td>
                        <span
                          className={`status-pill ${
                            c.status === "available"
                              ? "status-pill--paid"
                              : "status-pill--refunded"
                          }`}
                        >
                          {c.status}
                        </span>
                      </td>
                      <td className="rh-muted">
                        <div>Credited: {formatDateTime(c.created_at)}</div>
                        {c.reversed_at && (
                          <div>Reversed: {formatDateTime(c.reversed_at)}</div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {subTab === "ledger" && (
        <div className="rh-card rh-table-card">
          <div className="rh-card__head">
            <div>
              <h2>Append-Only Wallet Ledger</h2>
              <p className="rh-muted">Latest 200 immutable financial events</p>
            </div>
          </div>
          {filteredTransactions.length === 0 ? (
            <div className="rh-empty-state">
              <p className="rh-muted">No wallet ledger entries recorded yet.</p>
            </div>
          ) : (
            <div className="rh-table-scroll">
              <table className="rh-table">
                <thead>
                  <tr>
                    <th>Event</th>
                    <th>Referrer</th>
                    <th>Amount</th>
                    <th>Description</th>
                    <th>Timestamp</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTransactions.map((tx) => (
                    <tr key={tx.id}>
                      <td>
                        <strong>
                          {TX_LABELS[tx.transaction_type] ?? tx.transaction_type}
                        </strong>
                      </td>
                      <td>
                        <div className="rh-table-person">
                          <strong>{tx.referrer_code}</strong>
                          <span>{tx.referrer_email}</span>
                        </div>
                      </td>
                      <td className="rh-mono">
                        <strong>{formatPaiseAsRupees(tx.amount_paise)}</strong>
                      </td>
                      <td>{tx.description}</td>
                      <td className="rh-muted rh-nowrap">
                        {formatDateTime(tx.created_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
