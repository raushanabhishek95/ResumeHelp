"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { loadRazorpayCheckoutScript } from "@/lib/razorpay-client";

type PaymentFlowState =
  | "idle"
  | "order_created"
  | "pending"
  | "success"
  | "failed";

interface AdminPaymentTestClientProps {
  adminEmail: string;
  keyMode: "live" | "test" | "missing";
}

interface VerifiedPaymentResult {
  paymentId: string;
  orderId: string;
  amountPaise: number;
  currency: string;
  method: string;
}

const STATE_META: Record<
  PaymentFlowState,
  { label: string; pillClass: string }
> = {
  idle: { label: "Ready", pillClass: "status-pill--neutral" },
  order_created: { label: "Order Created", pillClass: "status-pill--new" },
  pending: { label: "Payment Pending", pillClass: "status-pill--pending" },
  success: { label: "Payment Successful", pillClass: "status-pill--paid" },
  failed: { label: "Payment Failed", pillClass: "status-pill--failed" },
};

export function AdminPaymentTestClient({
  adminEmail,
  keyMode,
}: AdminPaymentTestClientProps) {
  const [flowState, setFlowState] = useState<PaymentFlowState>("idle");
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [activeOrderId, setActiveOrderId] = useState<string | null>(null);
  const [verifiedPayment, setVerifiedPayment] =
    useState<VerifiedPaymentResult | null>(null);

  const actionLockRef = useRef(false);
  const verifiedLockRef = useRef(false);

  const startLiveTestPayment = async (forceNewOrder = false) => {
    if (actionLockRef.current || busy || verifiedLockRef.current) return;

    actionLockRef.current = true;
    setBusy(true);
    setErrorMessage("");

    try {
      await loadRazorpayCheckoutScript();

      let orderId = !forceNewOrder ? activeOrderId : null;
      let checkoutKeyId = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID?.trim() || "";
      let amountPaise = 100;
      let currency = "INR";

      if (!orderId) {
        const createRes = await fetch("/api/admin/payment-test/create-order", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ forceNew: forceNewOrder }),
        });

        const createData = await createRes.json().catch(() => ({}));
        if (!createRes.ok || !createData.order_id) {
          throw new Error(
            createData.error || "Could not create ₹1.00 Razorpay order."
          );
        }

        orderId = String(createData.order_id);
        amountPaise = Number(createData.amount ?? 100);
        currency = String(createData.currency || "INR");
        checkoutKeyId =
          String(createData.key_id || "").trim() || checkoutKeyId;

        setActiveOrderId(orderId);
        setFlowState("order_created");
      }

      if (!checkoutKeyId) {
        throw new Error(
          "Razorpay Key ID is missing. Check environment configuration."
        );
      }

      if (!window.Razorpay) {
        throw new Error("Razorpay Checkout failed to load.");
      }

      setFlowState("pending");

      const currentOrderId = orderId;
      const razorpay = new window.Razorpay({
        key: checkoutKeyId,
        amount: amountPaise,
        currency,
        name: "ResumeHelp",
        description: "Admin Live Payment Verification (₹1.00)",
        order_id: currentOrderId,
        prefill: {
          name: "ResumeHelp Admin",
          email: adminEmail,
        },
        theme: {
          color: "#1F3A8A",
        },
        modal: {
          confirm_close: true,
          ondismiss: () => {
            actionLockRef.current = false;
            setBusy(false);
            setFlowState("failed");
            setErrorMessage(
              "Checkout closed before payment completed. You can retry the same ₹1.00 order or create a fresh order."
            );
          },
        },
        handler: async (response) => {
          if (verifiedLockRef.current) return;
          setBusy(true);
          setFlowState("pending");
          setErrorMessage("");

          try {
            const verifyRes = await fetch("/api/admin/payment-test/verify", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
              }),
            });

            const verifyData = await verifyRes.json().catch(() => ({}));
            if (!verifyRes.ok || !verifyData.verified) {
              throw new Error(
                verifyData.error || "Server signature verification failed."
              );
            }

            verifiedLockRef.current = true;
            setFlowState("success");
            setVerifiedPayment({
              paymentId: String(verifyData.paymentId),
              orderId: String(verifyData.orderId),
              amountPaise: Number(verifyData.amountPaise ?? 100),
              currency: String(verifyData.currency || "INR"),
              method: String(verifyData.method || "unknown"),
            });
          } catch (verifyErr) {
            setFlowState("failed");
            setErrorMessage(
              verifyErr instanceof Error
                ? verifyErr.message
                : "Could not verify payment."
            );
          } finally {
            actionLockRef.current = false;
            setBusy(false);
          }
        },
      });

      razorpay.on("payment.failed", (failure) => {
        actionLockRef.current = false;
        setBusy(false);
        setFlowState("failed");
        setErrorMessage(
          failure.error?.description ||
            "Razorpay reported a payment failure. Please try again."
        );
      });

      razorpay.open();
    } catch (err) {
      actionLockRef.current = false;
      setBusy(false);
      setFlowState("failed");
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Could not start ₹1.00 payment verification."
      );
    }
  };

  const stateBadge = STATE_META[flowState];

  return (
    <div className="form-shell">
      <div className="card form-card">
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "0.75rem",
          }}
        >
          <div>
            <p className="field__hint">Temporary Admin Tool</p>
            <h1>Razorpay Live Payment Verification</h1>
          </div>
          <span className={`status-pill ${stateBadge.pillClass}`}>
            {stateBadge.label}
          </span>
        </div>

        <div className="notice">
          <p>
            <strong>Warning — Real ₹1.00 Live Transaction:</strong> This
            verification page executes a real ₹1.00 payment when Live keys are
            active (NOT a sandbox/test simulation).{" "}
            <strong>Automatic refunds are disabled.</strong> Remove this
            temporary page once verification succeeds.
          </p>
          <p className="field__hint" style={{ marginTop: "0.5rem" }}>
            Signed in as <strong>{adminEmail}</strong> • Active key mode:{" "}
            <strong>
              {keyMode === "live"
                ? "LIVE (rzp_live_)"
                : keyMode === "test"
                ? "TEST (rzp_test_)"
                : "NOT CONFIGURED"}
            </strong>
          </p>
        </div>

        {errorMessage && (
          <div className="form-error-banner" role="alert">
            {errorMessage}
          </div>
        )}

        {activeOrderId && flowState !== "success" && (
          <div className="invoice-status-bar">
            <div className="invoice-status-item">
              <span className="invoice-label">Order Status</span>
              <span className={`status-pill ${stateBadge.pillClass}`}>
                {stateBadge.label}
              </span>
            </div>
            <div className="invoice-status-item">
              <span className="invoice-label">Razorpay Order ID</span>
              <span className="invoice-value invoice-value--mono">
                {activeOrderId}
              </span>
            </div>
            <div className="invoice-status-item">
              <span className="invoice-label">Amount</span>
              <span className="invoice-value">₹1.00 (100 paise)</span>
            </div>
          </div>
        )}

        {flowState === "success" && verifiedPayment && (
          <div className="invoice-status-bar">
            <div className="invoice-status-item">
              <span className="invoice-label">Razorpay Payment ID</span>
              <span className="invoice-value invoice-value--mono">
                {verifiedPayment.paymentId}
              </span>
            </div>
            <div className="invoice-status-item">
              <span className="invoice-label">Razorpay Order ID</span>
              <span className="invoice-value invoice-value--mono">
                {verifiedPayment.orderId}
              </span>
            </div>
            <div className="invoice-status-item">
              <span className="invoice-label">Amount</span>
              <span className="invoice-value">
                ₹{(verifiedPayment.amountPaise / 100).toFixed(2)} (
                {verifiedPayment.currency})
              </span>
            </div>
            <div className="invoice-status-item">
              <span className="invoice-label">Payment Method</span>
              <span className="invoice-value">
                {verifiedPayment.method.toUpperCase()}
              </span>
            </div>
          </div>
        )}

        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: "0.75rem",
            alignItems: "center",
          }}
        >
          {flowState !== "success" ? (
            <>
              <button
                type="button"
                className="btn btn--primary"
                disabled={busy || keyMode === "missing"}
                onClick={() => startLiveTestPayment(false)}
              >
                {busy
                  ? "Processing..."
                  : activeOrderId
                  ? "Complete ₹1.00 Payment"
                  : "Pay ₹1.00 (Verify Live Razorpay)"}
              </button>
              {activeOrderId && !busy && (
                <button
                  type="button"
                  className="btn btn--secondary"
                  onClick={() => startLiveTestPayment(true)}
                >
                  Create Fresh ₹1.00 Order
                </button>
              )}
            </>
          ) : (
            <p className="field__hint">
              Payment verified with server HMAC-SHA256 signature and confirmed via
              Razorpay Payments API. Duplicate verification is locked.
            </p>
          )}
          <Link href="/admin" className="btn btn--secondary">
            Back to Admin Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
