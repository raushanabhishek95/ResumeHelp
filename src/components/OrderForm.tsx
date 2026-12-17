"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ConsentCheckboxes } from "@/components/ConsentCheckboxes";
import { ResumeUploader } from "@/components/ResumeUploader";
import { formatFileSize, validateResumeFileClient } from "@/lib/file-validation";
import {
  ADDONS,
  type AddonId,
  calculateOrderPricingPaise,
  formatPaiseAsRupees,
  formatRupees,
  getPlanLabel,
  type PlanId,
  PLANS,
} from "@/lib/pricing";
import { loadRazorpayCheckoutScript } from "@/lib/razorpay-client";
import { uploadResumeToSignedUrl } from "@/lib/upload-client";
import {
  CAREER_STATUSES,
  GRADUATION_YEARS,
  REFERRAL_CODE_REGEX,
} from "@/lib/validation";

interface OrderFormProps {
  initialPlan?: PlanId;
  initialReferralCode?: string;
  referralEnabled?: boolean;
}

interface PendingOrderRecord {
  orderId: string;
  createdAt: string;
  resumeName: string;
  resumeSize: number;
  selectedPlan: PlanId;
  addons: AddonId[];
  originalSubtotalPaise: number;
  referralDiscountPaise: number;
  finalAmountPaise: number;
  referralCode: string | null;
  fingerprint: string;
}

interface OrderConfirmation {
  orderId: string;
  createdAt: string;
  paymentId: string;
  razorpayOrderId: string;
  fullName: string;
  email: string;
  whatsappNumber: string;
  collegeUniversity: string;
  degreeSpecialisation: string;
  targetJobRole: string;
  resumeName: string;
  resumeSize: number;
  selected_plan: PlanId;
  addons: AddonId[];
  originalSubtotalPaise: number;
  referralDiscountPaise: number;
  appliedReferralCode: string | null;
  totalAmountPaise: number;
}

const TARGET_ROLE_EXAMPLES = [
  "Data Analyst",
  "Software Developer",
  "Business Analyst",
  "Data Scientist",
  "Other",
];

function formatInvoiceDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export function OrderForm({
  initialPlan = "standard",
  initialReferralCode = "",
  referralEnabled = false,
}: OrderFormProps) {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [whatsappNumber, setWhatsappNumber] = useState("");
  const [collegeUniversity, setCollegeUniversity] = useState("");
  const [degreeSpecialisation, setDegreeSpecialisation] = useState("");
  const [graduationYear, setGraduationYear] = useState<string>("");
  const [careerStatus, setCareerStatus] = useState<string>("");
  const [targetJobRole, setTargetJobRole] = useState("");
  const [additionalRequirements, setAdditionalRequirements] = useState("");

  const [selectedPlan, setSelectedPlan] = useState<PlanId>(initialPlan);
  const [addons, setAddons] = useState<AddonId[]>([]);
  const [noneAddonSelected, setNoneAddonSelected] = useState(true);

  const [referralInput, setReferralInput] = useState(
    referralEnabled ? initialReferralCode : ""
  );
  const [appliedReferralCode, setAppliedReferralCode] = useState<string | null>(
    null
  );
  const [referralBusy, setReferralBusy] = useState(false);
  const [referralError, setReferralError] = useState("");
  const [referralNotice, setReferralNotice] = useState("");

  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);

  const [infoConsent, setInfoConsent] = useState(false);
  const [privacyConsent, setPrivacyConsent] = useState(false);

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);
  const [statusLabel, setStatusLabel] = useState<string>("");
  const [pendingOrder, setPendingOrder] = useState<PendingOrderRecord | null>(
    null
  );
  const [confirmation, setConfirmation] = useState<OrderConfirmation | null>(
    null
  );

  const effectiveReferral = Boolean(referralEnabled && appliedReferralCode);
  const pricing = calculateOrderPricingPaise({
    planValue: selectedPlan,
    addonsValue: addons,
    hasReferralDiscount: effectiveReferral,
  });

  const validateAndApplyReferralCode = useCallback(
    async (rawCode: string, buyerEmail?: string) => {
      if (!referralEnabled) return;
      const code = rawCode.trim().toUpperCase();
      setReferralError("");
      setReferralNotice("");

      if (!code) {
        setReferralError("Please enter a referral code.");
        return;
      }
      if (!REFERRAL_CODE_REGEX.test(code)) {
        setReferralError("Invalid referral code format (example: RHXXXX99).");
        return;
      }

      setReferralBusy(true);
      try {
        const res = await fetch("/api/referral/validate-code", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            referral_code: code,
            email:
              buyerEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyerEmail.trim())
                ? buyerEmail.trim().toLowerCase()
                : undefined,
          }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok || !json.valid) {
          setAppliedReferralCode(null);
          setReferralError(
            json.error || "This referral code could not be applied."
          );
          return;
        }
        setAppliedReferralCode(String(json.referral_code));
        setReferralInput(String(json.referral_code));
        setReferralNotice(
          `Referral code ${json.referral_code} applied — 25% discount active.`
        );
        try {
          window.sessionStorage.setItem(
            "rh_referral_code",
            String(json.referral_code)
          );
        } catch {
          // Ignore storage restrictions
        }
      } catch {
        setReferralError("Could not validate referral code. Please try again.");
      } finally {
        setReferralBusy(false);
      }
    },
    [referralEnabled]
  );

  useEffect(() => {
    if (!referralEnabled) return;
    let codeToApply = initialReferralCode.trim().toUpperCase();
    if (!codeToApply) {
      try {
        const stored = window.sessionStorage
          .getItem("rh_referral_code")
          ?.trim()
          .toUpperCase();
        if (stored && REFERRAL_CODE_REGEX.test(stored)) {
          codeToApply = stored;
          setReferralInput(stored);
        }
      } catch {
        // Ignore storage restrictions
      }
    }
    if (codeToApply) {
      validateAndApplyReferralCode(codeToApply);
    }
  }, [referralEnabled, initialReferralCode, validateAndApplyReferralCode]);

  const handleRemoveReferralCode = () => {
    setAppliedReferralCode(null);
    setReferralInput("");
    setReferralError("");
    setReferralNotice("");
    try {
      window.sessionStorage.removeItem("rh_referral_code");
    } catch {
      // Ignore storage restrictions
    }
  };

  const toggleAddon = (id: AddonId) => {
    setNoneAddonSelected(false);
    setAddons((prev) => {
      const next = prev.includes(id)
        ? prev.filter((item) => item !== id)
        : [...prev, id];
      if (next.length === 0) {
        setNoneAddonSelected(true);
      }
      return next;
    });
  };

  const handleSelectNone = (checked: boolean) => {
    if (checked) {
      setAddons([]);
      setNoneAddonSelected(true);
    } else {
      setNoneAddonSelected(false);
    }
  };

  const buildBreakdownText = (): string => {
    const parts = [
      `${PLANS[selectedPlan].name} ${formatRupees(PLANS[selectedPlan].price)}`,
    ];
    for (const addonId of addons) {
      parts.push(
        `${ADDONS[addonId].shortLabel} ${formatRupees(ADDONS[addonId].price)}`
      );
    }
    if (pricing.referralDiscountPaise > 0) {
      return `${parts.join(" + ")} - 25% Referral (${formatPaiseAsRupees(pricing.referralDiscountPaise)}) = ${formatPaiseAsRupees(pricing.finalAmountPaise)}`;
    }
    return `${parts.join(" + ")} = ${formatPaiseAsRupees(pricing.finalAmountPaise)}`;
  };

  const validateClient = (): boolean => {
    const nextErrors: Record<string, string> = {};

    if (fullName.trim().length < 2) {
      nextErrors.full_name = "Please enter your full name.";
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      nextErrors.email = "Please enter a valid email address.";
    }
    const digits = whatsappNumber.replace(/\D/g, "");
    if (digits.length < 10 || digits.length > 15) {
      nextErrors.whatsapp_number =
        "Please enter a valid 10 to 15 digit WhatsApp number.";
    }
    if (collegeUniversity.trim().length < 2) {
      nextErrors.college_university =
        "Please enter your college or university name.";
    }
    if (degreeSpecialisation.trim().length < 2) {
      nextErrors.degree_specialisation =
        "Please enter your degree and specialisation.";
    }
    if (!graduationYear) {
      nextErrors.graduation_year = "Please select your graduation year.";
    }
    if (!careerStatus) {
      nextErrors.career_status = "Please select your current career status.";
    }
    if (targetJobRole.trim().length < 2) {
      nextErrors.target_job_role =
        "Please enter your target job role or industry.";
    }
    if (!resumeFile) {
      nextErrors.resume = "Please upload your resume (PDF, DOC, or DOCX).";
    } else {
      const fileErr = validateResumeFileClient(resumeFile);
      if (fileErr) nextErrors.resume = fileErr;
    }
    if (!infoConsent) {
      nextErrors.information_consent =
        "Please confirm your information is accurate and agree to the processing terms.";
    }
    if (!privacyConsent) {
      nextErrors.privacy_consent =
        "Please confirm you have read the Privacy Notice.";
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const buildOrderFingerprint = (): string =>
    JSON.stringify({
      fullName: fullName.trim(),
      email: email.trim().toLowerCase(),
      whatsappNumber: whatsappNumber.trim(),
      collegeUniversity: collegeUniversity.trim(),
      degreeSpecialisation: degreeSpecialisation.trim(),
      graduationYear,
      careerStatus,
      targetJobRole: targetJobRole.trim(),
      additionalRequirements: additionalRequirements.trim(),
      selectedPlan,
      addons: [...addons].sort(),
      referralCode: referralEnabled ? appliedReferralCode ?? "" : "",
      file: resumeFile
        ? `${resumeFile.name}:${resumeFile.size}:${resumeFile.lastModified}`
        : "",
    });

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submitting) return;

    setFormError("");
    if (!validateClient() || !resumeFile) {
      setFormError("Please fix the highlighted fields before continuing.");
      return;
    }

    setSubmitting(true);

    try {
      const fingerprint = buildOrderFingerprint();
      let activeOrder =
        pendingOrder && pendingOrder.fingerprint === fingerprint
          ? pendingOrder
          : null;

      if (!activeOrder) {
        setUploadProgress(0);
        setStatusLabel("Uploading resume...");
        const uploaded = await uploadResumeToSignedUrl(
          resumeFile,
          "order",
          setUploadProgress
        );

        setStatusLabel("Creating order...");
        const response = await fetch("/api/orders", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            full_name: fullName.trim(),
            email: email.trim().toLowerCase(),
            whatsapp_number: whatsappNumber.trim(),
            college_university: collegeUniversity.trim(),
            degree_specialisation: degreeSpecialisation.trim(),
            graduation_year: graduationYear,
            career_status: careerStatus,
            target_job_role: targetJobRole.trim(),
            additional_requirements: additionalRequirements.trim(),
            selected_plan: selectedPlan,
            addons,
            referral_code:
              referralEnabled && appliedReferralCode ? appliedReferralCode : "",
            ...uploaded,
            information_consent: true,
            privacy_consent: true,
          }),
        });

        const result = await response.json().catch(() => ({}));
        if (!response.ok || !result.orderId) {
          const msg =
            result.error || "Could not submit your order. Please try again.";
          if (/referral/i.test(msg)) {
            setReferralError(msg);
          }
          throw new Error(msg);
        }

        const serverFinalPaise =
          typeof result.final_amount_paise === "number"
            ? result.final_amount_paise
            : pricing.finalAmountPaise;
        const serverSubtotalPaise =
          typeof result.original_subtotal_paise === "number"
            ? result.original_subtotal_paise
            : pricing.originalSubtotalPaise;
        const serverDiscountPaise =
          typeof result.referral_discount_paise === "number"
            ? result.referral_discount_paise
            : pricing.referralDiscountPaise;

        activeOrder = {
          orderId: String(result.orderId),
          createdAt: String(result.created_at || new Date().toISOString()),
          resumeName: uploaded.resume_original_name,
          resumeSize: uploaded.resume_size_bytes,
          selectedPlan,
          addons: [...addons],
          originalSubtotalPaise: serverSubtotalPaise,
          referralDiscountPaise: serverDiscountPaise,
          finalAmountPaise: serverFinalPaise,
          referralCode:
            typeof result.referral_code === "string" && result.referral_code
              ? result.referral_code
              : null,
          fingerprint,
        };
        setPendingOrder(activeOrder);
      }

      setUploadProgress(null);
      setStatusLabel("Preparing payment checkout...");

      await loadRazorpayCheckoutScript();

      const createOrderRes = await fetch("/api/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId: activeOrder.orderId,
          amount: activeOrder.finalAmountPaise,
          currency: "INR",
        }),
      });

      const razorpayOrderData = await createOrderRes.json().catch(() => ({}));
      if (!createOrderRes.ok || !razorpayOrderData.order_id) {
        throw new Error(
          razorpayOrderData.error ||
            "Could not start Razorpay checkout. Please try again."
        );
      }

      const razorpayKeyId =
        String(razorpayOrderData.key_id || "").trim() ||
        process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID?.trim() ||
        "";

      if (!razorpayKeyId) {
        throw new Error(
          "Online payment is not configured on the server yet. Please contact support."
        );
      }

      if (!window.Razorpay) {
        throw new Error("Razorpay checkout is unavailable right now.");
      }

      const contactDigits = whatsappNumber.replace(/\D/g, "").slice(-10);
      const savedOrder = activeOrder;
      const shortOrderRef = savedOrder.orderId.slice(0, 8).toUpperCase();

      const razorpay = new window.Razorpay({
        key: razorpayKeyId,
        amount: Number(razorpayOrderData.amount),
        currency: String(razorpayOrderData.currency || "INR"),
        name: "ResumeHelp",
        description: `${PLANS[savedOrder.selectedPlan].name} — Order #${shortOrderRef}`,
        order_id: String(razorpayOrderData.order_id),
        prefill: {
          name: fullName.trim(),
          email: email.trim().toLowerCase(),
          contact: contactDigits,
        },
        notes: {
          resumehelp_order_id: savedOrder.orderId,
          selected_plan: savedOrder.selectedPlan,
        },
        theme: {
          color: "#1F3A8A",
        },
        modal: {
          confirm_close: true,
          ondismiss: () => {
            setSubmitting(false);
            setStatusLabel("");
            setFormError(
              `Payment was cancelled before completion. Your order details (#${shortOrderRef}) are saved — click Complete Payment below whenever you're ready.`
            );
          },
        },
        handler: async (paymentResponse) => {
          setSubmitting(true);
          setStatusLabel("Verifying payment...");
          setFormError("");
          try {
            const verifyRes = await fetch("/api/verify-payment", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                orderId: savedOrder.orderId,
                razorpay_order_id: paymentResponse.razorpay_order_id,
                razorpay_payment_id: paymentResponse.razorpay_payment_id,
                razorpay_signature: paymentResponse.razorpay_signature,
              }),
            });

            const verifyData = await verifyRes.json().catch(() => ({}));
            if (!verifyRes.ok || !verifyData.verified) {
              throw new Error(
                verifyData.error ||
                  "Payment signature verification failed. Please contact support with your payment ID."
              );
            }

            setPendingOrder(null);
            try {
              window.sessionStorage.removeItem("rh_referral_code");
            } catch {
              // Ignore storage restrictions
            }
            setConfirmation({
              orderId: savedOrder.orderId,
              createdAt: savedOrder.createdAt,
              paymentId: String(paymentResponse.razorpay_payment_id),
              razorpayOrderId: String(paymentResponse.razorpay_order_id),
              fullName: fullName.trim(),
              email: email.trim().toLowerCase(),
              whatsappNumber: whatsappNumber.trim(),
              collegeUniversity: collegeUniversity.trim(),
              degreeSpecialisation: degreeSpecialisation.trim(),
              targetJobRole: targetJobRole.trim(),
              resumeName: savedOrder.resumeName,
              resumeSize: savedOrder.resumeSize,
              selected_plan: savedOrder.selectedPlan,
              addons: savedOrder.addons,
              originalSubtotalPaise: savedOrder.originalSubtotalPaise,
              referralDiscountPaise: savedOrder.referralDiscountPaise,
              appliedReferralCode: savedOrder.referralCode,
              totalAmountPaise: savedOrder.finalAmountPaise,
            });
            window.scrollTo({ top: 0, behavior: "smooth" });
          } catch (verifyErr) {
            const msg =
              verifyErr instanceof Error
                ? verifyErr.message
                : "Could not verify payment. Please contact support.";
            setFormError(msg);
          } finally {
            setSubmitting(false);
            setStatusLabel("");
          }
        },
      });

      razorpay.on("payment.failed", (failureResponse) => {
        setSubmitting(false);
        setStatusLabel("");
        setFormError(
          failureResponse.error?.description ||
            "Payment failed. Please try again using UPI, Card, or NetBanking."
        );
      });

      setStatusLabel("Waiting for payment in Razorpay...");
      razorpay.open();
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Something went wrong. Please try again.";
      setFormError(message);
      setSubmitting(false);
      setStatusLabel("");
      setUploadProgress(null);
    }
  };

  if (confirmation) {
    const planObj = PLANS[confirmation.selected_plan];
    const invoiceRef = confirmation.orderId.slice(0, 8).toUpperCase();

    return (
      <div className="invoice-card">
        <div className="invoice-banner">
          <div className="invoice-banner__icon" aria-hidden="true">
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
              <polyline points="22 4 12 14.01 9 11.01" />
            </svg>
          </div>
          <div className="invoice-banner__text">
            <span className="invoice-banner__eyebrow">
              Order Invoice #{invoiceRef}
            </span>
            <h2>Order and payment confirmed</h2>
            <p>
              Your payment has been verified automatically. Our team has your
              resume details and will begin work shortly.
            </p>
          </div>
        </div>

        <div className="invoice-body">
          <div className="invoice-status-bar">
            <div className="invoice-status-item">
              <span className="invoice-label">Order ID</span>
              <span className="invoice-value invoice-value--mono">
                {confirmation.orderId}
              </span>
            </div>
            <div className="invoice-status-item">
              <span className="invoice-label">Date</span>
              <span className="invoice-value">
                {formatInvoiceDate(confirmation.createdAt)}
              </span>
            </div>
            <div className="invoice-status-item">
              <span className="invoice-label">Payment Status</span>
              <span className="status-pill status-pill--paid">
                Paid
              </span>
            </div>
            <div className="invoice-status-item">
              <span className="invoice-label">Payment ID</span>
              <span className="invoice-value invoice-value--mono">
                {confirmation.paymentId}
              </span>
            </div>
          </div>

          <div className="invoice-meta-grid">
            <div className="invoice-meta-box">
              <h2>Billed To</h2>
              <p>
                <strong>{confirmation.fullName}</strong>
              </p>
              <p>{confirmation.email}</p>
              <p>WhatsApp: {confirmation.whatsappNumber}</p>
            </div>

            <div className="invoice-meta-box">
              <h2>Order Details</h2>
              <p>
                {confirmation.degreeSpecialisation} •{" "}
                {confirmation.collegeUniversity}
              </p>
              <p>Target Role: {confirmation.targetJobRole}</p>
              <p>
                Resume: {confirmation.resumeName} (
                {formatFileSize(confirmation.resumeSize)})
              </p>
            </div>
          </div>

          <div className="invoice-items">
            <div className="invoice-items__head">
              <span>Description</span>
              <span>Amount</span>
            </div>

            <div className="invoice-items__row">
              <div>
                <strong>{getPlanLabel(confirmation.selected_plan)}</strong>
                <p className="field__hint">{planObj.summary}</p>
              </div>
              <span className="invoice-items__amount">
                {formatRupees(planObj.price)}
              </span>
            </div>

            {confirmation.addons.map((addonId) => {
              const addon = ADDONS[addonId];
              return (
                <div key={addonId} className="invoice-items__row">
                  <div>
                    <strong>{addon.name}</strong>
                    <p className="field__hint">{addon.description}</p>
                  </div>
                  <span className="invoice-items__amount">
                    {formatRupees(addon.price)}
                  </span>
                </div>
              );
            })}

            {confirmation.referralDiscountPaise > 0 && (
              <div className="invoice-items__row">
                <div>
                  <strong>
                    Referral Discount (
                    {confirmation.appliedReferralCode ?? "CODE"} — 25% off)
                  </strong>
                  <p className="field__hint">Applied to plan and add-ons</p>
                </div>
                <span className="invoice-items__amount">
                  -{formatPaiseAsRupees(confirmation.referralDiscountPaise)}
                </span>
              </div>
            )}

            <div className="invoice-items__total">
              <span>Total Paid</span>
              <span>{formatPaiseAsRupees(confirmation.totalAmountPaise)}</span>
            </div>
          </div>

          <div className="invoice-next-steps">
            <h2>What happens next?</h2>
            <ol className="order-steps">
              <li>
                Your online payment of{" "}
                <strong>{formatPaiseAsRupees(confirmation.totalAmountPaise)}</strong>{" "}
                is verified (Payment ID:{" "}
                <span className="invoice-value--mono">
                  {confirmation.paymentId}
                </span>
                ).
              </li>
              <li>
                {confirmation.selected_plan === "premium"
                  ? `I'll message you on WhatsApp (${confirmation.whatsappNumber}) to confirm a time slot for your 15-20 minute personal call.`
                  : "I've received your uploaded resume and details and will prepare your resume."}
              </li>
              <li>
                {confirmation.selected_plan === "premium"
                  ? "Your resume will be delivered in PDF and editable Word formats within 3 days after the call."
                  : "Your resume will be delivered in PDF and editable Word formats within 3 days."}
              </li>
            </ol>
          </div>

          <div className="notice">
            <p>
              Need help or have a question about your order? Email us at{" "}
              <a href="mailto:ResumeHelpOfficial@proton.me">
                ResumeHelpOfficial@proton.me
              </a>
              .
            </p>
          </div>

          <div className="invoice-actions no-print">
            <button
              type="button"
              className="btn btn--secondary"
              onClick={() => window.print()}
            >
              Print / Save Invoice
            </button>
            <Link href="/" className="btn btn--primary">
              Back to Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="order-workspace">
      <form className="card form-card" onSubmit={handleSubmit} noValidate>
      {formError && (
        <div className="form-error-banner" role="alert">
          {formError}
        </div>
      )}

      <div className="form-section">
        <h2 className="form-section__title">
          <span className="form-section__step" aria-hidden="true">01</span>
          Personal Information
        </h2>
        <div className="form-grid form-grid--2">
          <div className="field">
            <label htmlFor="order-full-name" className="field__label">
              Full Name <span className="field__required">*</span>
            </label>
            <input
              id="order-full-name"
              type="text"
              className="field__input"
              placeholder="e.g. Aarav Sharma"
              value={fullName}
              disabled={submitting}
              aria-invalid={Boolean(errors.full_name)}
              onChange={(e) => setFullName(e.target.value)}
              required
            />
            {errors.full_name && (
              <p className="field__error">{errors.full_name}</p>
            )}
          </div>

          <div className="field">
            <label htmlFor="order-email" className="field__label">
              Email Address <span className="field__required">*</span>
            </label>
            <input
              id="order-email"
              type="email"
              className="field__input"
              placeholder="e.g. aarav@example.com"
              value={email}
              disabled={submitting}
              aria-invalid={Boolean(errors.email)}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            {errors.email && <p className="field__error">{errors.email}</p>}
          </div>

          <div className="field">
            <label htmlFor="order-whatsapp" className="field__label">
              WhatsApp Number <span className="field__required">*</span>
            </label>
            <input
              id="order-whatsapp"
              type="tel"
              className="field__input"
              placeholder="e.g. +91 98765 43210"
              value={whatsappNumber}
              disabled={submitting}
              aria-invalid={Boolean(errors.whatsapp_number)}
              onChange={(e) => setWhatsappNumber(e.target.value)}
              required
            />
            {errors.whatsapp_number && (
              <p className="field__error">{errors.whatsapp_number}</p>
            )}
          </div>

          <div className="field">
            <label htmlFor="order-college" className="field__label">
              College / University Name <span className="field__required">*</span>
            </label>
            <input
              id="order-college"
              type="text"
              className="field__input"
              placeholder="e.g. Delhi University"
              value={collegeUniversity}
              disabled={submitting}
              aria-invalid={Boolean(errors.college_university)}
              onChange={(e) => setCollegeUniversity(e.target.value)}
              required
            />
            {errors.college_university && (
              <p className="field__error">{errors.college_university}</p>
            )}
          </div>

          <div className="field">
            <label htmlFor="order-degree" className="field__label">
              Degree and Specialisation <span className="field__required">*</span>
            </label>
            <input
              id="order-degree"
              type="text"
              className="field__input"
              placeholder="e.g. B.Tech Computer Science"
              value={degreeSpecialisation}
              disabled={submitting}
              aria-invalid={Boolean(errors.degree_specialisation)}
              onChange={(e) => setDegreeSpecialisation(e.target.value)}
              required
            />
            {errors.degree_specialisation && (
              <p className="field__error">{errors.degree_specialisation}</p>
            )}
          </div>

          <div className="field">
            <label htmlFor="order-grad-year" className="field__label">
              Graduation Year <span className="field__required">*</span>
            </label>
            <select
              id="order-grad-year"
              className="field__select"
              value={graduationYear}
              disabled={submitting}
              aria-invalid={Boolean(errors.graduation_year)}
              onChange={(e) => setGraduationYear(e.target.value)}
              required
            >
              <option value="">Select graduation year</option>
              {GRADUATION_YEARS.map((year) => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
            </select>
            {errors.graduation_year && (
              <p className="field__error">{errors.graduation_year}</p>
            )}
          </div>

          <div className="field">
            <label htmlFor="order-career-status" className="field__label">
              Current Career Status <span className="field__required">*</span>
            </label>
            <select
              id="order-career-status"
              className="field__select"
              value={careerStatus}
              disabled={submitting}
              aria-invalid={Boolean(errors.career_status)}
              onChange={(e) => setCareerStatus(e.target.value)}
              required
            >
              <option value="">Select current career status</option>
              {CAREER_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>
            {errors.career_status && (
              <p className="field__error">{errors.career_status}</p>
            )}
          </div>
        </div>
      </div>

      <div className="form-section">
        <h2 className="form-section__title">
          <span className="form-section__step" aria-hidden="true">02</span>
          Career Information
        </h2>
        <div className="field">
          <label htmlFor="order-target-role" className="field__label">
            Target Job Role / Industry <span className="field__required">*</span>
          </label>
          <input
            id="order-target-role"
            type="text"
            list="target-role-examples"
            className="field__input"
            placeholder="e.g. Data Analyst, Software Developer, Business Analyst, Data Scientist, Other"
            value={targetJobRole}
            disabled={submitting}
            aria-invalid={Boolean(errors.target_job_role)}
            onChange={(e) => setTargetJobRole(e.target.value)}
            required
          />
          <datalist id="target-role-examples">
            {TARGET_ROLE_EXAMPLES.map((role) => (
              <option key={role} value={role} />
            ))}
          </datalist>
          <p className="field__hint">
            Examples: Data Analyst, Software Developer, Business Analyst, Data
            Scientist, Other
          </p>
          {errors.target_job_role && (
            <p className="field__error">{errors.target_job_role}</p>
          )}
        </div>

        <div className="field">
          <label htmlFor="order-requirements" className="field__label">
            Additional Requirements (Optional)
          </label>
          <textarea
            id="order-requirements"
            className="field__textarea"
            placeholder="Share specific job links, focus areas, or notes for your resume..."
            value={additionalRequirements}
            disabled={submitting}
            onChange={(e) => setAdditionalRequirements(e.target.value)}
          />
        </div>
      </div>

      <div className="form-section">
        <h2 className="form-section__title">
          <span className="form-section__step" aria-hidden="true">03</span>
          Select Your Resume Plan
        </h2>
        <div className="plan-picker" role="radiogroup" aria-label="Resume plan">
          {(["standard", "premium"] as const).map((planId) => {
            const plan = PLANS[planId];
            const isSelected = selectedPlan === planId;
            return (
              <label
                key={plan.id}
                className={`plan-option${isSelected ? " is-selected" : ""}`}
              >
                <input
                  type="radio"
                  name="selected_plan"
                  value={plan.id}
                  checked={isSelected}
                  disabled={submitting}
                  className="plan-option__radio"
                  onChange={() => setSelectedPlan(plan.id)}
                />
                {plan.badge && (
                  <span className="badge badge--accent">{plan.badge}</span>
                )}
                <div className="plan-option__head">
                  <span className="plan-option__name">{plan.name}</span>
                  <span className="plan-option__price">
                    {formatRupees(plan.price)}
                  </span>
                </div>
                <p className="field__hint">{plan.summary}</p>
                <ul className="pricing-card__features">
                  {plan.features.map((feat) => (
                    <li key={feat}>{feat}</li>
                  ))}
                </ul>
                <span className="plan-option__state">
                  {isSelected ? "Selected Plan" : "Choose This Plan"}
                </span>
              </label>
            );
          })}
        </div>
      </div>

      <div className="form-section">
        <h2 className="form-section__title">
          <span className="form-section__step" aria-hidden="true">04</span>
          Optional Add-ons
        </h2>
        <div className="addon-list">
          {(["linkedin", "cover_letter"] as const).map((addonId) => {
            const addon = ADDONS[addonId];
            const checked = addons.includes(addonId);
            return (
              <label
                key={addon.id}
                className={`checkbox-card${checked ? " is-selected" : ""}`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={submitting}
                  onChange={() => toggleAddon(addonId)}
                />
                <div>
                  <strong>
                    {addon.name}: {formatRupees(addon.price)}
                  </strong>
                  <p className="field__hint">{addon.description}</p>
                </div>
              </label>
            );
          })}

          <label
            className={`checkbox-card${noneAddonSelected ? " is-selected" : ""}`}
          >
            <input
              type="checkbox"
              checked={noneAddonSelected}
              disabled={submitting}
              onChange={(e) => handleSelectNone(e.target.checked)}
            />
            <div>
              <strong>None</strong>
            </div>
          </label>
        </div>

        <div className="price-summary" aria-live="polite">
          <p className="price-summary__breakdown">{buildBreakdownText()}</p>
          <p className="price-summary__total">
            Total Payable: {formatPaiseAsRupees(pricing.finalAmountPaise)}
          </p>
        </div>
      </div>

      {referralEnabled && (
        <div className="form-section">
          <h2 className="form-section__title">
            <span className="form-section__step" aria-hidden="true">04B</span>
            Referral Code (Optional — Save 25%)
          </h2>
          <p className="field__hint" style={{ marginBottom: "0.75rem" }}>
            Have a friend&apos;s referral code? Apply it for an instant 25%
            discount on your plan and add-ons. Cannot be combined with the 10%
            group discount.
          </p>
          <div className="ref-apply-row">
            <input
              type="text"
              className="field__input ref-code-input"
              placeholder="Enter referral code (e.g. RHXXXX99)"
              maxLength={14}
              value={referralInput}
              disabled={submitting || referralBusy || Boolean(appliedReferralCode)}
              onChange={(e) => {
                setReferralInput(e.target.value.toUpperCase());
                setReferralError("");
              }}
              aria-label="Referral code"
            />
            {appliedReferralCode ? (
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                disabled={submitting}
                onClick={handleRemoveReferralCode}
              >
                Remove
              </button>
            ) : (
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                disabled={submitting || referralBusy || !referralInput.trim()}
                onClick={() => validateAndApplyReferralCode(referralInput, email)}
              >
                {referralBusy ? "Checking..." : "Apply Code"}
              </button>
            )}
          </div>
          {referralError && (
            <p className="field__error" role="alert" style={{ marginTop: "0.4rem" }}>
              {referralError}
            </p>
          )}
          {referralNotice && (
            <p className="ref-apply-success" role="status" style={{ marginTop: "0.4rem" }}>
              {referralNotice} (Saving {formatPaiseAsRupees(pricing.referralDiscountPaise)})
            </p>
          )}
        </div>
      )}

      <div className="form-section">
        <h2 className="form-section__title">
          <span className="form-section__step" aria-hidden="true">05</span>
          Resume Upload <span className="field__required">*</span>
        </h2>
        <ResumeUploader
          file={resumeFile}
          error={errors.resume}
          uploadProgress={uploadProgress}
          disabled={submitting}
          onFileSelect={(file, validationError) => {
            setResumeFile(file);
            setErrors((prev) => {
              const next = { ...prev };
              if (validationError) next.resume = validationError;
              else delete next.resume;
              return next;
            });
          }}
        />
      </div>

      <div className="form-section">
        <h2 className="form-section__title">
          <span className="form-section__step" aria-hidden="true">06</span>
          Required Consent
        </h2>
        <ConsentCheckboxes
          infoConsent={infoConsent}
          privacyConsent={privacyConsent}
          infoError={errors.information_consent}
          privacyError={errors.privacy_consent}
          disabled={submitting}
          onInfoChange={setInfoConsent}
          onPrivacyChange={setPrivacyConsent}
        />
      </div>

      <div>
        <button
          type="submit"
          className="btn btn--primary btn--full"
          disabled={submitting}
        >
          {submitting
            ? statusLabel || "Processing..."
            : pendingOrder
            ? `Complete Payment - ${formatPaiseAsRupees(pendingOrder.finalAmountPaise)}`
            : `Proceed to Pay - ${formatPaiseAsRupees(pricing.finalAmountPaise)}`}
        </button>
        <p className="field__hint" style={{ marginTop: "0.5rem" }}>
          Pay online via UPI, Cards, or NetBanking with Razorpay.
        </p>
      </div>
    </form>

    <aside className="order-sidebar card" aria-label="Order summary">
      <div className="order-sidebar__head">
        <h2>Order Summary</h2>
        <span className="status-pill status-pill--neutral">
          {selectedPlan === "premium" ? "Premium" : "Standard"}
        </span>
      </div>

      <div className="order-sidebar__rows">
        <div className="order-sidebar__row">
          <span>{PLANS[selectedPlan].name}</span>
          <strong>{formatRupees(PLANS[selectedPlan].price)}</strong>
        </div>
        {addons.map((addonId) => (
          <div key={addonId} className="order-sidebar__row">
            <span>{ADDONS[addonId].name}</span>
            <strong>{formatRupees(ADDONS[addonId].price)}</strong>
          </div>
        ))}
        {addons.length === 0 && (
          <div className="order-sidebar__row order-sidebar__row--muted">
            <span>Add-ons</span>
            <span>None</span>
          </div>
        )}
        {pricing.referralDiscountPaise > 0 && (
          <div className="order-sidebar__row order-sidebar__row--discount">
            <span>Referral ({appliedReferralCode} · 25% off)</span>
            <strong>-{formatPaiseAsRupees(pricing.referralDiscountPaise)}</strong>
          </div>
        )}
      </div>

      <div className="order-sidebar__total">
        <span>Total Payable</span>
        <strong>{formatPaiseAsRupees(pricing.finalAmountPaise)}</strong>
      </div>

      <ul className="order-sidebar__notes">
        <li>
          {selectedPlan === "premium"
            ? "Delivery within 3 days after your 15-20 minute personal call."
            : "Delivery within 3 days of receiving complete information."}
        </li>
        <li>Delivered in PDF and editable Word formats.</li>
        <li>
          {selectedPlan === "premium"
            ? "Includes 1 revision within 5 days of delivery."
            : "Includes 1 small fix within 5 days of delivery."}
        </li>
        <li>Instant online payment via UPI, Cards, or NetBanking (Razorpay).</li>
      </ul>
    </aside>
  </div>
  );
}
