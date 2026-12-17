"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { GoogleMark } from "@/components/GoogleMark";
import {
  formatPaiseAsRupees,
  MINIMUM_WITHDRAWAL_PAISE,
} from "@/lib/pricing";
import {
  createSupabaseBrowserClient,
  signInWithGoogleOAuth,
} from "@/lib/supabase/browser";
import { UPI_ID_REGEX } from "@/lib/validation";

interface ReferralDashboardProps {
  initialStatus: "unauthenticated" | "wrong_provider" | "authenticated";
  initialEmail: string | null;
  initialAuthError?: string | null;
  referralEnabled: boolean;
}

interface ReferralProfilePayload {
  email: string;
  referral_code: string;
  upi_id: string | null;
  is_active: boolean;
  created_at: string;
}

interface WalletSummaryPayload {
  total_earned_paise: number;
  reversed_paise: number;
  available_balance_paise: number;
  reserved_balance_paise: number;
  paid_out_paise: number;
  minimum_withdrawal_paise: number;
}

interface CommissionItem {
  id: string;
  order_ref: string;
  commission_amount_paise: number;
  status: "available" | "reversed";
  created_at: string;
  reversed_at: string | null;
  customer_label: string;
  plan_label: string;
  addon_labels: string[];
}

interface PayoutRequestItem {
  id: string;
  amount_paise: number;
  upi_id: string;
  status: "requested" | "paid" | "rejected";
  transaction_reference: string | null;
  admin_notes: string | null;
  created_at: string;
  processed_at: string | null;
}

interface WalletTransactionItem {
  id: string;
  transaction_type: string;
  amount_paise: number;
  description: string;
  created_at: string;
}

interface DashboardResponse {
  profile: ReferralProfilePayload;
  wallet: WalletSummaryPayload;
  stats: {
    successful_referrals: number;
    total_commissions_count: number;
    reversed_commissions_count: number;
  };
  commissions: CommissionItem[];
  payout_requests: PayoutRequestItem[];
  transactions: WalletTransactionItem[];
}

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

const TX_LABELS: Record<string, string> = {
  COMMISSION_CREDIT: "Commission Credited",
  COMMISSION_REVERSAL: "Commission Reversed",
  WITHDRAWAL_RESERVE: "Withdrawal Reserved",
  WITHDRAWAL_RELEASE: "Withdrawal Released",
  WITHDRAWAL_PAID: "Payout Sent",
};

export function ReferralDashboard({
  initialStatus,
  initialEmail,
  initialAuthError = null,
  referralEnabled,
}: ReferralDashboardProps) {
  const [authStatus, setAuthStatus] = useState(initialStatus);
  const [userEmail, setUserEmail] = useState<string | null>(initialEmail);
  const [authBusy, setAuthBusy] = useState(false);

  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(initialStatus === "authenticated");
  const [error, setError] = useState<string>(initialAuthError ?? "");
  const [notice, setNotice] = useState<string>("");

  const [copiedType, setCopiedType] = useState<"code" | "link" | null>(null);

  const [upiInput, setUpiInput] = useState("");
  const [savingUpi, setSavingUpi] = useState(false);

  const [withdrawRupees, setWithdrawRupees] = useState("");
  const [withdrawUpi, setWithdrawUpi] = useState("");
  const [withdrawing, setWithdrawing] = useState(false);

  useEffect(() => {
    if (
      authStatus === "authenticated" &&
      window.location.search.includes("auth_error=")
    ) {
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, [authStatus]);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/referral/dashboard", { cache: "no-store" });
      const json = await res.json().catch(() => ({}));
      if (res.status === 401) {
        setAuthStatus("unauthenticated");
        setData(null);
        return;
      }
      if (res.status === 403) {
        setAuthStatus("wrong_provider");
        setData(null);
        return;
      }
      if (!res.ok) {
        throw new Error(json.error || "Could not load your referral dashboard.");
      }

      const payload = json as DashboardResponse;
      setData(payload);
      setUpiInput(payload.profile.upi_id ?? "");
      setWithdrawUpi((prev) => prev || payload.profile.upi_id || "");

      const rawAvail = payload.wallet.available_balance_paise;
      const withdrawable = Math.max(0, rawAvail);
      setWithdrawRupees((prev) => {
        if (prev) return prev;
        if (withdrawable >= MINIMUM_WITHDRAWAL_PAISE) {
          return (withdrawable / 100).toFixed(withdrawable % 100 === 0 ? 0 : 2);
        }
        return "";
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not load dashboard."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authStatus === "authenticated") {
      loadDashboard();
    }
  }, [authStatus, loadDashboard]);

  const handleGoogleSignIn = async () => {
    if (authBusy) return;
    setAuthBusy(true);
    setError("");
    try {
      const { error: oauthErr } = await signInWithGoogleOAuth("/referral");
      if (oauthErr) {
        setError(oauthErr.message || "Could not connect to Google.");
        setAuthBusy(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Google sign-in failed.");
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    if (authBusy) return;
    setAuthBusy(true);
    try {
      const supabase = createSupabaseBrowserClient();
      await supabase.auth.signOut();
      setAuthStatus("unauthenticated");
      setUserEmail(null);
      setData(null);
    } catch {
      setError("Could not sign out cleanly. Please refresh the page.");
    } finally {
      setAuthBusy(false);
    }
  };

  const shareOrigin =
    typeof window !== "undefined" ? window.location.origin : "https://resumehelp.in";
  const shareUrl = data
    ? `${shareOrigin}/order?ref=${encodeURIComponent(data.profile.referral_code)}`
    : "";

  const handleCopy = async (value: string, type: "code" | "link") => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedType(type);
      window.setTimeout(() => setCopiedType(null), 2200);
    } catch {
      setError("Copy failed. Please copy the text manually.");
    }
  };

  const handleSaveUpi = async (event: React.FormEvent) => {
    event.preventDefault();
    if (savingUpi) return;
    setError("");
    setNotice("");

    const trimmed = upiInput.trim();
    if (trimmed && !UPI_ID_REGEX.test(trimmed)) {
      setError("Enter a valid UPI ID (example: yourname@okaxis).");
      return;
    }

    setSavingUpi(true);
    try {
      const res = await fetch("/api/referral/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ upi_id: trimmed || null }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error || "Could not update UPI ID.");
      }
      setData((prev) =>
        prev ? { ...prev, profile: { ...prev.profile, upi_id: json.profile.upi_id } } : prev
      );
      if (json.profile.upi_id) {
        setWithdrawUpi(json.profile.upi_id);
      }
      setNotice("Saved UPI ID for future payouts.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save UPI ID.");
    } finally {
      setSavingUpi(false);
    }
  };

  const handleWithdrawSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (withdrawing || !data) return;
    setError("");
    setNotice("");

    const normalizedNum = Number(withdrawRupees.trim());
    if (!Number.isFinite(normalizedNum) || normalizedNum <= 0) {
      setError("Enter a valid withdrawal amount in rupees.");
      return;
    }
    const amountPaise = Math.round(normalizedNum * 100);
    if (amountPaise < MINIMUM_WITHDRAWAL_PAISE) {
      setError("Minimum withdrawal amount is ₹50.");
      return;
    }

    const availablePaise = Math.max(0, data.wallet.available_balance_paise);
    if (amountPaise > availablePaise) {
      setError(
        `Withdrawal exceeds your available balance (${formatPaiseAsRupees(availablePaise)}).`
      );
      return;
    }

    const targetUpi = withdrawUpi.trim();
    if (!UPI_ID_REGEX.test(targetUpi)) {
      setError("Enter a valid UPI ID (example: yourname@okaxis).");
      return;
    }

    setWithdrawing(true);
    try {
      const res = await fetch("/api/referral/withdraw", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount_paise: amountPaise,
          upi_id: targetUpi,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error || "Could not submit withdrawal request.");
      }

      setNotice(
        json.message ||
          "Withdrawal request submitted! Amount reserved for manual UPI payout."
      );
      setWithdrawRupees("");
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Withdrawal request failed.");
    } finally {
      setWithdrawing(false);
    }
  };

  if (authStatus !== "authenticated") {
    return (
      <div className="ref-stack">
        {!referralEnabled && (
          <div className="notice notice--warning">
            <p>
              <strong>Pre-Launch Preview:</strong> Referral code discounts on the{" "}
              <Link href="/order">Order page</Link> are currently disabled until
              database setup and testing are finalized.
            </p>
          </div>
        )}

        {error && (
          <div className="form-error-banner" role="alert">
            {error}
          </div>
        )}

        <div className="card ref-auth-card">
          <div>
            <h2>Sign in with Google to get your Referral Code</h2>
            <p className="field__hint" style={{ marginTop: "0.35rem" }}>
              {authStatus === "wrong_provider" && userEmail
                ? `Signed in as ${userEmail}, which is not a Google account. Please sign in using Google to access Refer & Earn.`
                : "Give your friends 25% off their ResumeHelp order and earn instant UPI rewards once their payment is verified."}
            </p>
          </div>

          <button
            type="button"
            className="btn btn--google"
            onClick={handleGoogleSignIn}
            disabled={authBusy}
          >
            <GoogleMark />
            <span>
              {authBusy ? "Connecting to Google..." : "Continue with Google"}
            </span>
          </button>

          <div className="ref-rules-grid">
            <div className="ref-rule-item">
              <strong>Friend Gets 25% Off</strong>
              <span>Applied to Student Standard, Premium &amp; both add-ons</span>
            </div>
            <div className="ref-rule-item">
              <strong>Instant Commission</strong>
              <span>₹50 on Standard · ₹100 on Premium · +₹15 per add-on</span>
            </div>
            <div className="ref-rule-item">
              <strong>Min ₹50 UPI Payout</strong>
              <span>Available immediately after Razorpay payment capture</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const wallet = data?.wallet;
  const rawAvailable = wallet?.available_balance_paise ?? 0;
  const withdrawablePaise = Math.max(0, rawAvailable);
  const hasNegativeDeficit = rawAvailable < 0;

  return (
    <div className="ref-stack">
      {!referralEnabled && (
        <div className="notice notice--warning">
          <p>
            <strong>Customer Checkout Gated:</strong> Referral codes are not yet
            enabled on the public order form while rollout verification finishes.
          </p>
        </div>
      )}

      {error && (
        <div className="form-error-banner" role="alert">
          {error}
        </div>
      )}
      {notice && (
        <div className="notice notice--accent" role="status">
          <p>{notice}</p>
        </div>
      )}

      <div className="card ref-account-bar">
        <div>
          <span className="field__hint">Signed in with Google</span>
          <p>
            <strong>{userEmail}</strong>
          </p>
        </div>
        <div className="ref-inline-actions">
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={loadDashboard}
            disabled={loading}
          >
            {loading ? "Refreshing..." : "Refresh"}
          </button>
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={handleSignOut}
            disabled={authBusy}
          >
            Sign Out
          </button>
        </div>
      </div>

      {loading && !data ? (
        <div className="card">
          <p className="field__hint">Loading your referral wallet and stats...</p>
        </div>
      ) : data ? (
        <>
          {/* Share Card */}
          <div className="card ref-share-card">
            <div className="ref-share-card__head">
              <div>
                <h2>Your Referral Code &amp; Link</h2>
                <p className="field__hint">
                  Share this link with friends. They save 25% and your commission
                  credits instantly upon payment.
                </p>
              </div>
              <span
                className={`status-pill ${
                  data.profile.is_active
                    ? "status-pill--paid"
                    : "status-pill--failed"
                }`}
              >
                {data.profile.is_active ? "Active" : "Inactive"}
              </span>
            </div>

            <div className="ref-share-boxes">
              <div className="ref-copy-box">
                <span className="field__hint">Referral Code</span>
                <div className="ref-copy-box__row">
                  <code className="ref-code-text">
                    {data.profile.referral_code}
                  </code>
                  <button
                    type="button"
                    className="btn btn--secondary btn--sm"
                    onClick={() =>
                      handleCopy(data.profile.referral_code, "code")
                    }
                  >
                    {copiedType === "code" ? "Copied" : "Copy Code"}
                  </button>
                </div>
              </div>

              <div className="ref-copy-box">
                <span className="field__hint">Shareable Referral Link</span>
                <div className="ref-copy-box__row">
                  <input
                    type="text"
                    readOnly
                    value={shareUrl}
                    aria-label="Shareable referral link"
                    className="field__input ref-link-input"
                    onClick={(e) => (e.target as HTMLInputElement).select()}
                  />
                  <button
                    type="button"
                    className="btn btn--primary btn--sm"
                    onClick={() => handleCopy(shareUrl, "link")}
                  >
                    {copiedType === "link" ? "Link Copied" : "Copy Link"}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {hasNegativeDeficit && (
            <div className="notice notice--warning" role="alert">
              <p>
                <strong>Balance Adjustment Notice:</strong> A referred order was
                refunded while funds were reserved or already paid out, leaving a{" "}
                <strong>{formatPaiseAsRupees(Math.abs(rawAvailable))}</strong>{" "}
                clawback deficit. New commissions will automatically settle this
                balance before withdrawals resume.
              </p>
            </div>
          )}

          {/* Wallet KPI Grid */}
          <div className="ref-kpi-grid">
            <div className="card ref-kpi-card">
              <span className="field__hint">Available to Withdraw</span>
              <strong className="ref-kpi-value ref-kpi-value--accent">
                {formatPaiseAsRupees(withdrawablePaise)}
              </strong>
              <span className="field__hint">
                Min withdrawal: {formatPaiseAsRupees(MINIMUM_WITHDRAWAL_PAISE)}
              </span>
            </div>

            <div className="card ref-kpi-card">
              <span className="field__hint">Successful Referrals</span>
              <strong className="ref-kpi-value">
                {data.stats.successful_referrals}
              </strong>
              <span className="field__hint">
                {data.stats.reversed_commissions_count} reversed
              </span>
            </div>

            <div className="card ref-kpi-card">
              <span className="field__hint">Total Commissions Earned</span>
              <strong className="ref-kpi-value ref-kpi-value--primary">
                {formatPaiseAsRupees(wallet?.total_earned_paise ?? 0)}
              </strong>
              <span className="field__hint">
                Paid out: {formatPaiseAsRupees(wallet?.paid_out_paise ?? 0)}
              </span>
            </div>

            <div className="card ref-kpi-card">
              <span className="field__hint">Pending / Reversed</span>
              <strong className="ref-kpi-value">
                {formatPaiseAsRupees(wallet?.reserved_balance_paise ?? 0)}
              </strong>
              <span className="field__hint">
                Reversed: {formatPaiseAsRupees(wallet?.reversed_paise ?? 0)}
              </span>
            </div>
          </div>

          {/* Rules, UPI Settings & Withdraw Form */}
          <div className="ref-two-col">
            <div className="card ref-panel">
              <h2>Request UPI Withdrawal</h2>
              <p className="field__hint">
                Payouts are reviewed and sent manually to your UPI ID (minimum
                ₹50). Requested funds move to Reserved until processed.
              </p>

              <form onSubmit={handleWithdrawSubmit} className="ref-form-stack">
                <div className="field">
                  <label htmlFor="ref-withdraw-amount" className="field__label">
                    Withdrawal Amount (₹)
                  </label>
                  <input
                    id="ref-withdraw-amount"
                    type="number"
                    min={50}
                    step="0.01"
                    placeholder="50"
                    className="field__input"
                    value={withdrawRupees}
                    disabled={
                      withdrawing || withdrawablePaise < MINIMUM_WITHDRAWAL_PAISE
                    }
                    onChange={(e) => setWithdrawRupees(e.target.value)}
                  />
                </div>

                <div className="field">
                  <label htmlFor="ref-withdraw-upi" className="field__label">
                    UPI ID
                  </label>
                  <input
                    id="ref-withdraw-upi"
                    type="text"
                    placeholder="yourname@okaxis"
                    className="field__input"
                    value={withdrawUpi}
                    disabled={
                      withdrawing || withdrawablePaise < MINIMUM_WITHDRAWAL_PAISE
                    }
                    onChange={(e) => setWithdrawUpi(e.target.value)}
                  />
                </div>

                <button
                  type="submit"
                  className="btn btn--primary"
                  disabled={
                    withdrawing ||
                    !data.profile.is_active ||
                    withdrawablePaise < MINIMUM_WITHDRAWAL_PAISE
                  }
                >
                  {withdrawing
                    ? "Submitting Request..."
                    : withdrawablePaise < MINIMUM_WITHDRAWAL_PAISE
                    ? "Minimum ₹50 Balance Required"
                    : "Request UPI Payout"}
                </button>
              </form>
            </div>

            <div className="card ref-panel">
              <h2>Saved UPI &amp; Commission Rates</h2>
              <form onSubmit={handleSaveUpi} className="ref-form-stack">
                <div className="field">
                  <label htmlFor="ref-saved-upi" className="field__label">
                    Default Payout UPI ID
                  </label>
                  <div className="ref-copy-box__row">
                    <input
                      id="ref-saved-upi"
                      type="text"
                      placeholder="yourname@okaxis"
                      className="field__input"
                      value={upiInput}
                      disabled={savingUpi}
                      onChange={(e) => setUpiInput(e.target.value)}
                    />
                    <button
                      type="submit"
                      className="btn btn--secondary btn--sm"
                      disabled={savingUpi}
                    >
                      {savingUpi ? "Saving..." : "Save"}
                    </button>
                  </div>
                </div>
              </form>

              <div className="ref-rate-list">
                <div className="ref-rate-row">
                  <span>Student Standard (₹249)</span>
                  <strong>₹50 commission</strong>
                </div>
                <div className="ref-rate-row">
                  <span>Student Premium (₹699)</span>
                  <strong>₹100 commission</strong>
                </div>
                <div className="ref-rate-row">
                  <span>LinkedIn / Cover Letter Add-on (₹99)</span>
                  <strong>+₹15 each</strong>
                </div>
                <p className="field__hint">
                  Self-referrals are blocked automatically. If a referred order is
                  refunded, its commission is reversed from your wallet.
                </p>
              </div>
            </div>
          </div>

          {/* Commission History */}
          <div className="card ref-table-card">
            <div className="ref-panel-head">
              <h2>Commission History</h2>
              <span className="field__hint">
                {data.commissions.length} records
              </span>
            </div>
            {data.commissions.length === 0 ? (
              <p className="field__hint">
                No commissions yet. Share your link to earn on your first
                verified referral order.
              </p>
            ) : (
              <div className="ref-table-scroll">
                <table className="ref-table">
                  <thead>
                    <tr>
                      <th>Order</th>
                      <th>Customer &amp; Plan</th>
                      <th>Commission</th>
                      <th>Status</th>
                      <th>Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.commissions.map((c) => (
                      <tr key={c.id}>
                        <td className="ref-mono">#{c.order_ref}</td>
                        <td>
                          <strong>{c.customer_label}</strong>
                          <div className="field__hint">
                            {c.plan_label}
                            {c.addon_labels.length > 0
                              ? ` + ${c.addon_labels.join(", ")}`
                              : ""}
                          </div>
                        </td>
                        <td className="ref-mono">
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
                            {c.status === "available" ? "Available" : "Reversed"}
                          </span>
                        </td>
                        <td className="field__hint">{formatDate(c.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Withdrawal History & Ledger */}
          <div className="card ref-table-card">
            <div className="ref-panel-head">
              <h2>Withdrawal History</h2>
              <span className="field__hint">
                {data.payout_requests.length} requests
              </span>
            </div>
            {data.payout_requests.length === 0 ? (
              <p className="field__hint">No withdrawal requests submitted yet.</p>
            ) : (
              <div className="ref-table-scroll">
                <table className="ref-table">
                  <thead>
                    <tr>
                      <th>Amount</th>
                      <th>UPI ID</th>
                      <th>Status</th>
                      <th>UTR / Notes</th>
                      <th>Requested</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.payout_requests.map((req) => (
                      <tr key={req.id}>
                        <td className="ref-mono">
                          <strong>{formatPaiseAsRupees(req.amount_paise)}</strong>
                        </td>
                        <td className="ref-mono">{req.upi_id}</td>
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
                            <span className="ref-mono">
                              Ref: {req.transaction_reference}
                            </span>
                          ) : null}
                          {req.admin_notes ? (
                            <div className="field__hint">{req.admin_notes}</div>
                          ) : !req.transaction_reference ? (
                            <span className="field__hint">Awaiting admin review</span>
                          ) : null}
                        </td>
                        <td className="field__hint">{formatDate(req.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Ledger History */}
          {data.transactions.length > 0 && (
            <div className="card ref-table-card">
              <div className="ref-panel-head">
                <h2>Wallet Ledger</h2>
                <span className="field__hint">Latest 50 entries</span>
              </div>
              <div className="ref-table-scroll">
                <table className="ref-table">
                  <thead>
                    <tr>
                      <th>Event</th>
                      <th>Amount</th>
                      <th>Details</th>
                      <th>Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.transactions.map((tx) => (
                      <tr key={tx.id}>
                        <td>{TX_LABELS[tx.transaction_type] ?? tx.transaction_type}</td>
                        <td className="ref-mono">
                          <strong>{formatPaiseAsRupees(tx.amount_paise)}</strong>
                        </td>
                        <td className="field__hint">{tx.description}</td>
                        <td className="field__hint">{formatDate(tx.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      ) : null}
    </div>
  );
}
