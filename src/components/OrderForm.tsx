"use client";

import Link from "next/link";
import { useState } from "react";
import { ConsentCheckboxes } from "@/components/ConsentCheckboxes";
import { ResumeUploader } from "@/components/ResumeUploader";
import { formatFileSize, validateResumeFileClient } from "@/lib/file-validation";
import {
  ADDONS,
  type AddonId,
  calculateOrderTotal,
  formatRupees,
  getPlanLabel,
  type PlanId,
  PLANS,
} from "@/lib/pricing";
import { uploadResumeToSignedUrl } from "@/lib/upload-client";
import { CAREER_STATUSES, GRADUATION_YEARS } from "@/lib/validation";

interface OrderFormProps {
  initialPlan?: PlanId;
}

interface OrderConfirmation {
  orderId: string;
  createdAt: string;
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
  total_amount: number;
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

export function OrderForm({ initialPlan = "standard" }: OrderFormProps) {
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

  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);

  const [infoConsent, setInfoConsent] = useState(false);
  const [privacyConsent, setPrivacyConsent] = useState(false);

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);
  const [confirmation, setConfirmation] = useState<OrderConfirmation | null>(
    null
  );

  const totalAmount = calculateOrderTotal(selectedPlan, addons);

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
    return `${parts.join(" + ")} = ${formatRupees(totalAmount)}`;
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

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submitting) return;

    setFormError("");
    if (!validateClient() || !resumeFile) {
      setFormError("Please fix the highlighted fields before submitting.");
      return;
    }

    setSubmitting(true);
    setUploadProgress(0);

    try {
      const uploaded = await uploadResumeToSignedUrl(
        resumeFile,
        "order",
        setUploadProgress
      );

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
          ...uploaded,
          information_consent: true,
          privacy_consent: true,
        }),
      });

      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          result.error || "Could not submit your order. Please try again."
        );
      }

      setConfirmation({
        orderId: String(result.orderId),
        createdAt: String(result.created_at || new Date().toISOString()),
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
        whatsappNumber: whatsappNumber.trim(),
        collegeUniversity: collegeUniversity.trim(),
        degreeSpecialisation: degreeSpecialisation.trim(),
        targetJobRole: targetJobRole.trim(),
        resumeName: uploaded.resume_original_name,
        resumeSize: uploaded.resume_size_bytes,
        selected_plan: selectedPlan,
        addons,
        total_amount: Number(result.total_amount ?? totalAmount),
      });
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Something went wrong. Please try again.";
      setFormError(message);
    } finally {
      setSubmitting(false);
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
            <h2>Thank you! Your order is confirmed.</h2>
            <p>
              Our team will contact you soon on your submitted details to
              complete UPI payment and get started on your resume.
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
              <span className="status-pill status-pill--pending">
                Pending Verification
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

            <div className="invoice-items__total">
              <span>Total Payable</span>
              <span>{formatRupees(confirmation.total_amount)}</span>
            </div>
          </div>

          <div className="invoice-next-steps">
            <h2>What happens next?</h2>
            <ol className="order-steps">
              <li>
                <strong>Our team will contact you soon</strong> on your
                submitted number ({confirmation.whatsappNumber}) or email (
                {confirmation.email}) to share UPI payment details.
              </li>
              <li>
                Once you complete the UPI payment, our team verifies it and
                updates your order status.
              </li>
              <li>
                Resume preparation begins immediately after payment verification
                (work starts after payment is confirmed).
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
        <h2 className="form-section__title">Personal Information</h2>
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
        <h2 className="form-section__title">Career Information</h2>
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
        <h2 className="form-section__title">Select Your Resume Plan</h2>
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
        <h2 className="form-section__title">Optional Add-ons</h2>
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
            Total Payable: {formatRupees(totalAmount)}
          </p>
        </div>
      </div>

      <div className="form-section">
        <h2 className="form-section__title">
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
        <h2 className="form-section__title">Required Consent</h2>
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
            ? "Submitting Order..."
            : `Submit Order - ${formatRupees(totalAmount)}`}
        </button>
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
      </div>

      <div className="order-sidebar__total">
        <span>Total Payable</span>
        <strong>{formatRupees(totalAmount)}</strong>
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
        <li>Work begins after manual UPI payment verification.</li>
      </ul>
    </aside>
  </div>
  );
}
