"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ConsentCheckboxes } from "@/components/ConsentCheckboxes";
import { GoogleMark } from "@/components/GoogleMark";
import { ResumeUploader } from "@/components/ResumeUploader";
import {
  type AllowedExtension,
  validateResumeFileClient,
} from "@/lib/file-validation";
import type {
  DailyUsageSnapshot,
  FreeCheckAuthSummary,
} from "@/lib/free-check-auth";
import type {
  ResumeAnalysisReport,
  ResumeRating,
} from "@/lib/resume-analysis-types";
import {
  createSupabaseBrowserClient,
  signInWithGoogleOAuth,
} from "@/lib/supabase/browser";
import { uploadResumeToSignedUrl } from "@/lib/upload-client";

const PDF_DOCX_EXTENSIONS: readonly AllowedExtension[] = [".pdf", ".docx"];

interface FreeCheckFormProps {
  initialAuth: FreeCheckAuthSummary;
  initialAuthError?: string | null;
}

function getRatingVariant(rating: ResumeRating): string {
  if (rating === "Good") return "good";
  if (rating === "Average") return "average";
  return "needs-improvement";
}

function getScoreTone(score: number): string {
  if (score >= 75) return "good";
  if (score >= 50) return "average";
  return "needs-improvement";
}

function getSubmissionFingerprint(
  file: File,
  email: string,
  targetRole: string
): string {
  return `${file.name}:${file.size}:${file.lastModified}:${email
    .trim()
    .toLowerCase()}:${targetRole.trim().toLowerCase()}`;
}

export function FreeCheckForm({
  initialAuth,
  initialAuthError = null,
}: FreeCheckFormProps) {
  const [authState, setAuthState] = useState<FreeCheckAuthSummary>(initialAuth);
  const [authBusy, setAuthBusy] = useState(false);

  const [fullName, setFullName] = useState(initialAuth.fullName ?? "");
  const [email, setEmail] = useState(initialAuth.email ?? "");
  const [whatsappNumber, setWhatsappNumber] = useState("");
  const [targetJobRole, setTargetJobRole] = useState("");
  const [additionalNotes, setAdditionalNotes] = useState("");
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);

  const [infoConsent, setInfoConsent] = useState(false);
  const [privacyConsent, setPrivacyConsent] = useState(false);

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState(initialAuthError ?? "");
  const [submitting, setSubmitting] = useState(false);
  const [report, setReport] = useState<ResumeAnalysisReport | null>(null);

  const cachedReportsRef = useRef<Map<string, ResumeAnalysisReport>>(new Map());
  const reportTopRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (
      authState.status === "authenticated" &&
      window.location.search.includes("auth_error=")
    ) {
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, [authState.status]);

  const isGoogleSignedIn = authState.status === "authenticated";
  const remainingToday = authState.usage.remainingToday;
  const limitReached = isGoogleSignedIn && remainingToday <= 0;

  const handleGoogleSignIn = async () => {
    if (authBusy || submitting) return;
    setFormError("");
    setAuthBusy(true);

    try {
      const { error } = await signInWithGoogleOAuth("/free-resume-check");
      if (error) {
        setFormError(
          error.message || "Could not connect to Google. Please try again."
        );
        setAuthBusy(false);
      }
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Could not connect to Google. Please try again.";
      setFormError(message);
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    if (authBusy || submitting) return;
    setAuthBusy(true);
    setFormError("");
    try {
      const supabase = createSupabaseBrowserClient();
      await supabase.auth.signOut();
      setResumeFile(null);
      setAuthState((prev) => ({
        status: "unauthenticated",
        email: null,
        fullName: null,
        usage: {
          ...prev.usage,
          usedToday: 0,
          remainingToday: prev.usage.limit,
        },
      }));
    } catch {
      setFormError("Could not sign out right now. Please refresh the page.");
    } finally {
      setAuthBusy(false);
    }
  };

  const validateClient = (): boolean => {
    const nextErrors: Record<string, string> = {};

    if (fullName.trim().length < 2) {
      nextErrors.full_name = "Please enter your full name.";
    }

    const trimmedEmail = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      nextErrors.email = "Please enter a valid email address.";
    }

    const digits = whatsappNumber.replace(/\D/g, "");
    if (
      !/^\+?[\d\s()-]{10,16}$/.test(whatsappNumber.trim()) ||
      digits.length < 10 ||
      digits.length > 15
    ) {
      nextErrors.whatsapp_number = "Please enter a valid WhatsApp number.";
    }

    if (targetJobRole.trim().length < 2) {
      nextErrors.target_job_role = "Please enter your target job role or industry.";
    }

    if (!resumeFile) {
      nextErrors.resume = "Please upload your resume (PDF or DOCX).";
    } else {
      const fileErr = validateResumeFileClient(resumeFile, PDF_DOCX_EXTENSIONS);
      if (fileErr) nextErrors.resume = fileErr;
    }

    if (!infoConsent) {
      nextErrors.information_consent =
        "Please confirm your information is accurate and agree to processing.";
    }
    if (!privacyConsent) {
      nextErrors.privacy_consent =
        "Please confirm you have read the Privacy Notice.";
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const scrollToReport = () => {
    window.setTimeout(() => {
      reportTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 60);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submitting) return;

    if (!isGoogleSignedIn) {
      setFormError(
        "Please sign in with your Google account first to upload and check your resume."
      );
      return;
    }

    if (limitReached) {
      setFormError(
        "Daily free limit reached (2 of 2 checks used today for this Google account). Please try again tomorrow or choose a paid plan."
      );
      return;
    }

    setFormError("");
    if (!validateClient() || !resumeFile) {
      setFormError("Please fix the highlighted fields before continuing.");
      return;
    }

    const fingerprint = getSubmissionFingerprint(
      resumeFile,
      email,
      targetJobRole
    );
    const sessionHit = cachedReportsRef.current.get(fingerprint);
    if (sessionHit) {
      setReport(sessionHit);
      scrollToReport();
      return;
    }

    setSubmitting(true);
    setUploadProgress(0);

    try {
      const uploaded = await uploadResumeToSignedUrl(
        resumeFile,
        "free-check",
        setUploadProgress
      );

      const response = await fetch("/api/free-checks/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: fullName.trim(),
          email: email.trim().toLowerCase(),
          whatsapp_number: whatsappNumber.trim(),
          target_job_role: targetJobRole.trim(),
          additional_notes: additionalNotes.trim(),
          ...uploaded,
          information_consent: infoConsent,
          privacy_consent: privacyConsent,
        }),
      });

      const result = await response.json().catch(() => ({}));
      if (result.dailyUsage) {
        setAuthState((prev) => ({
          ...prev,
          usage: result.dailyUsage as DailyUsageSnapshot,
        }));
      }

      if (!response.ok || !result.report) {
        if (response.status === 401) {
          setAuthState((prev) => ({
            ...prev,
            status: "unauthenticated",
            email: null,
          }));
        }
        throw new Error(
          result.error ||
            "Could not complete the resume analysis. Please try again."
        );
      }

      const generatedReport = result.report as ResumeAnalysisReport;
      cachedReportsRef.current.set(fingerprint, generatedReport);
      setReport(generatedReport);
      scrollToReport();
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

  const handleReset = () => {
    setReport(null);
    setResumeFile(null);
    setUploadProgress(null);
    setErrors({});
    setFormError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  if (report) {
    const ratingClass = getRatingVariant(report.rating);
    const radius = 46;
    const circumference = 2 * Math.PI * radius;
    const clampedScore = Math.max(0, Math.min(100, report.overallScore));
    const dashOffset = circumference * (1 - clampedScore / 100);

    return (
      <div className="ai-report" ref={reportTopRef}>
        {/* Score Overview Card */}
        <div className="card ai-report__hero">
          <div className="ai-report__score-block">
            <div
              className={`ai-score-gauge ai-score-gauge--${ratingClass}`}
              role="img"
              aria-label={`Overall Resume Readiness Score: ${report.overallScore} out of 100`}
            >
              <svg viewBox="0 0 112 112" className="ai-score-gauge__svg" aria-hidden="true">
                <circle
                  cx="56"
                  cy="56"
                  r={radius}
                  fill="none"
                  stroke="rgba(15, 23, 42, 0.08)"
                  strokeWidth="8"
                />
                <circle
                  cx="56"
                  cy="56"
                  r={radius}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                  transform="rotate(-90 56 56)"
                />
              </svg>
              <div className="ai-score-gauge__center">
                <span className="ai-score-ring__value">{report.overallScore}</span>
                <span className="ai-score-ring__max">/ 100</span>
              </div>
            </div>

            <div className="ai-report__summary">
              <div className="ai-report__badges">
                <span className={`ai-rating-pill ai-rating-pill--${ratingClass}`}>
                  {report.rating}
                </span>
                <span className="field__hint">Resume Readiness Score</span>
              </div>
              <h2>Your AI Resume Assessment</h2>
              <p className="field__hint">
                File: <strong>{report.fileName}</strong>
                {report.assessedTargetRole
                  ? ` · Target Role: ${report.assessedTargetRole}`
                  : ""}
              </p>
            </div>
          </div>

          <div className="notice notice--primary ai-report__disclaimer">
            <p>{report.disclaimer}</p>
          </div>
        </div>

        {/* 5-Category Scores */}
        <div className="card ai-report__section">
          <div className="ai-report__section-head">
            <h3>Category-Wise Breakdown</h3>
            <span className="field__hint">Equal 20% weight per category</span>
          </div>

          <div className="ai-categories-grid">
            {report.categories.map((cat) => {
              const tone = getScoreTone(cat.score);
              return (
                <article key={cat.id} className="ai-category-card">
                  <div className="ai-category-card__top">
                    <h4>{cat.label}</h4>
                    <span className={`ai-score-chip ai-score-chip--${tone}`}>
                      {cat.score} / 100
                    </span>
                  </div>
                  <div
                    className="ai-meter"
                    role="progressbar"
                    aria-valuenow={cat.score}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={`${cat.label} score`}
                  >
                    <div
                      className={`ai-meter__fill ai-meter__fill--${tone}`}
                      style={{
                        transform: `scaleX(${Math.max(0, Math.min(100, cat.score)) / 100})`,
                      }}
                    />
                  </div>
                  <p>{cat.feedback}</p>
                </article>
              );
            })}
          </div>
        </div>

        {/* 3 Strengths & 3 Weaknesses */}
        <div className="ai-sw-grid">
          <div className="card ai-report__section ai-sw-card ai-sw-card--strength">
            <h3>3 Key Strengths</h3>
            <ul className="ai-bullet-list">
              {report.strengths.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          </div>

          <div className="card ai-report__section ai-sw-card ai-sw-card--weakness">
            <h3>3 Key Weaknesses</h3>
            <ul className="ai-bullet-list">
              {report.weaknesses.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          </div>
        </div>

        {/* Missing Sections + Project Suggestions */}
        <div className="ai-sw-grid">
          <div className="card ai-report__section">
            <h3>Missing Sections &amp; Important Details</h3>
            {report.missingSections.length > 0 ? (
              <ul className="ai-bullet-list">
                {report.missingSections.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            ) : (
              <p className="field__hint">
                All core student/fresher sections appear present. Focus on
                sharpening clarity and impact below.
              </p>
            )}
          </div>

          <div className="card ai-report__section">
            <h3>Project Description Suggestions</h3>
            <ul className="ai-bullet-list">
              {report.projectSuggestions.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          </div>
        </div>

        {/* Relevant Skills & Keywords */}
        <div className="card ai-report__section">
          <h3>Relevant Skills &amp; Keywords Suggestions</h3>
          <p className="field__hint">
            Add these skills or keywords only where you genuinely have hands-on
            familiarity or coursework/project experience:
          </p>
          <div className="ai-keyword-chips">
            {report.skillKeywordSuggestions.map((kw, idx) => (
              <span key={idx} className="ai-keyword-chip">
                {kw}
              </span>
            ))}
          </div>
        </div>

        {/* Final Recommendations */}
        <div className="card ai-report__section">
          <h3>Final Improvement Recommendations</h3>
          <ol className="ai-numbered-list">
            {report.recommendations.map((rec, idx) => (
              <li key={idx}>{rec}</li>
            ))}
          </ol>
        </div>

        {/* Paid Plans Upsell at End of Report */}
        <section
          className="card ai-plans-cta"
          aria-labelledby="ai-report-plans-heading"
        >
          <div className="ai-plans-cta__header">
            <h2 id="ai-report-plans-heading">
              Want help turning this feedback into a finished resume
            </h2>
            <p className="field__hint">
              Get AI-assisted drafting personally reviewed and fact-checked by
              the ResumeHelp founder.
            </p>
          </div>

          <div className="ai-plans-cta__grid">
            <article className="pricing-card">
              <h3 className="pricing-card__title">Student Standard</h3>
              <p className="pricing-card__price">₹249</p>
              <p className="pricing-card__summary">
                Professional resume preparation, ATS-friendly formatting, PDF +
                editable Word format and 1 small fix.
              </p>
              <div className="pricing-card__cta">
                <Link
                  href="/order?plan=standard"
                  className="btn btn--secondary btn--full"
                >
                  Choose Student Standard - ₹249
                </Link>
              </div>
            </article>

            <article className="pricing-card pricing-card--highlighted">
              <span className="badge badge--accent">
                Personal guidance included
              </span>
              <h3 className="pricing-card__title">Student Premium</h3>
              <p className="pricing-card__price">₹699</p>
              <p className="pricing-card__summary">
                Personal resume guidance call (15-20 minutes), resume
                preparation, PDF + editable Word format and 1 revision.
              </p>
              <div className="pricing-card__cta">
                <Link
                  href="/order?plan=premium"
                  className="btn btn--primary btn--full"
                >
                  Choose Student Premium - ₹699
                </Link>
              </div>
            </article>
          </div>

          <div className="ai-report__footer-actions">
            <button
              type="button"
              className="btn btn--secondary"
              onClick={handleReset}
            >
              {remainingToday > 0
                ? `Check Another Resume (${remainingToday} left today)`
                : "Back to Form (Daily Limit Reached)"}
            </button>
            <Link href="/" className="btn btn--secondary">
              Back to Home
            </Link>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="free-check-workspace">
      {!isGoogleSignedIn ? (
        <div className="card form-card">
          {formError && (
            <div className="form-error-banner" role="alert">
              {formError}
            </div>
          )}

          <div className="google-gate">
            <div className="google-gate__copy">
              <p className="google-gate__title">
                Sign in with your Google account to proceed
              </p>
              <p className="field__hint">
                {authState.status === "wrong_provider" && authState.email
                  ? `You are currently signed in as ${authState.email}. Please sign in with a Google account to access the free resume check (up to ${authState.usage.limit} checks per day per Google account).`
                  : `Each Google account gets up to ${authState.usage.limit} free AI resume checks per day. Sign in once with Google to open the form and upload your resume.`}
              </p>
            </div>
            <button
              type="button"
              className="btn google-gate__btn"
              onClick={handleGoogleSignIn}
              disabled={authBusy || submitting}
            >
              <GoogleMark />
              <span>
                {authBusy ? "Connecting to Google..." : "Continue with Google"}
              </span>
            </button>
          </div>
        </div>
      ) : (
        <form className="card form-card" onSubmit={handleSubmit} noValidate>
          {formError && (
            <div className="form-error-banner" role="alert">
              {formError}
            </div>
          )}

          <div className="google-session-bar">
            <div className="google-session-bar__info">
              <GoogleMark />
              <span className="google-session-bar__email">
                {authState.email}
              </span>
              <span
                className={`badge ${
                  remainingToday > 0 ? "badge--accent" : ""
                }`}
              >
                {remainingToday > 0
                  ? `${remainingToday} of ${authState.usage.limit} free checks left today`
                  : `Daily limit reached (2 of ${authState.usage.limit} used)`}
              </span>
            </div>
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={handleSignOut}
              disabled={authBusy || submitting}
            >
              {authBusy ? "Signing out..." : "Switch account"}
            </button>
          </div>

          {limitReached ? (
            <div className="notice notice--primary">
              <p>
                You have used both free resume checks for today on this Google
                account. Your daily limit resets tomorrow (12:00 AM IST), or
                you can order a professionally prepared resume anytime.
              </p>
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: "0.75rem",
                  marginTop: "0.875rem",
                }}
              >
                <Link
                  href="/order?plan=standard"
                  className="btn btn--primary btn--sm"
                >
                  Get Standard - ₹249
                </Link>
                <Link
                  href="/order?plan=premium"
                  className="btn btn--secondary btn--sm"
                >
                  Get Premium - ₹699
                </Link>
              </div>
            </div>
          ) : (
            <>
              <div className="form-section">
                <h2 className="form-section__title">
                  <span className="form-section__step" aria-hidden="true">01</span>
                  Your Details
                </h2>
                <div className="form-grid form-grid--2">
                  <div className="field">
                    <label htmlFor="free-full-name" className="field__label">
                      Full Name <span className="field__required">*</span>
                    </label>
                    <input
                      id="free-full-name"
                      type="text"
                      className="field__input"
                      placeholder="e.g. Ananya Sharma"
                      value={fullName}
                      disabled={submitting}
                      aria-invalid={Boolean(errors.full_name)}
                      onChange={(e) => {
                        setFullName(e.target.value);
                        if (errors.full_name) {
                          setErrors((prev) => {
                            const next = { ...prev };
                            delete next.full_name;
                            return next;
                          });
                        }
                      }}
                      required
                    />
                    {errors.full_name && (
                      <p className="field__error">{errors.full_name}</p>
                    )}
                  </div>

                  <div className="field">
                    <label htmlFor="free-email" className="field__label">
                      Email Address <span className="field__required">*</span>
                    </label>
                    <input
                      id="free-email"
                      type="email"
                      className="field__input"
                      placeholder="you@example.com"
                      value={email}
                      disabled={submitting}
                      aria-invalid={Boolean(errors.email)}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (errors.email) {
                          setErrors((prev) => {
                            const next = { ...prev };
                            delete next.email;
                            return next;
                          });
                        }
                      }}
                      required
                    />
                    {errors.email && (
                      <p className="field__error">{errors.email}</p>
                    )}
                  </div>

                  <div className="field">
                    <label htmlFor="free-whatsapp" className="field__label">
                      WhatsApp Number <span className="field__required">*</span>
                    </label>
                    <input
                      id="free-whatsapp"
                      type="tel"
                      className="field__input"
                      placeholder="+91 98765 43210"
                      value={whatsappNumber}
                      disabled={submitting}
                      aria-invalid={Boolean(errors.whatsapp_number)}
                      onChange={(e) => {
                        setWhatsappNumber(e.target.value);
                        if (errors.whatsapp_number) {
                          setErrors((prev) => {
                            const next = { ...prev };
                            delete next.whatsapp_number;
                            return next;
                          });
                        }
                      }}
                      required
                    />
                    {errors.whatsapp_number && (
                      <p className="field__error">{errors.whatsapp_number}</p>
                    )}
                  </div>

                  <div className="field">
                    <label htmlFor="free-target-role" className="field__label">
                      Target Job Role / Industry{" "}
                      <span className="field__required">*</span>
                    </label>
                    <input
                      id="free-target-role"
                      type="text"
                      className="field__input"
                      placeholder="e.g. Software Developer, Data Analyst, Business Analyst"
                      value={targetJobRole}
                      disabled={submitting}
                      aria-invalid={Boolean(errors.target_job_role)}
                      onChange={(e) => {
                        setTargetJobRole(e.target.value);
                        if (errors.target_job_role) {
                          setErrors((prev) => {
                            const next = { ...prev };
                            delete next.target_job_role;
                            return next;
                          });
                        }
                      }}
                      maxLength={140}
                      required
                    />
                    {errors.target_job_role && (
                      <p className="field__error">{errors.target_job_role}</p>
                    )}
                  </div>
                </div>

                <div className="field" style={{ marginTop: "1rem" }}>
                  <label htmlFor="free-notes" className="field__label">
                    Additional Notes (Optional)
                  </label>
                  <textarea
                    id="free-notes"
                    className="field__textarea"
                    placeholder="Share specific roles, skills, or sections you want highlighted."
                    value={additionalNotes}
                    disabled={submitting}
                    onChange={(e) => setAdditionalNotes(e.target.value)}
                    maxLength={2000}
                  />
                </div>
              </div>

              <div className="form-section">
                <h2 className="form-section__title">
                  <span className="form-section__step" aria-hidden="true">02</span>
                  Upload Your Resume <span className="field__required">*</span>
                </h2>
                <ResumeUploader
                  file={resumeFile}
                  error={errors.resume}
                  uploadProgress={uploadProgress}
                  disabled={submitting}
                  acceptedFormats="pdf_docx"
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
                  <span className="form-section__step" aria-hidden="true">03</span>
                  Required Consent
                </h2>
                <ConsentCheckboxes
                  infoConsent={infoConsent}
                  privacyConsent={privacyConsent}
                  infoError={errors.information_consent}
                  privacyError={errors.privacy_consent}
                  disabled={submitting}
                  onInfoChange={(checked) => {
                    setInfoConsent(checked);
                    if (checked) {
                      setErrors((prev) => {
                        const next = { ...prev };
                        delete next.information_consent;
                        return next;
                      });
                    }
                  }}
                  onPrivacyChange={(checked) => {
                    setPrivacyConsent(checked);
                    if (checked) {
                      setErrors((prev) => {
                        const next = { ...prev };
                        delete next.privacy_consent;
                        return next;
                      });
                    }
                  }}
                />
              </div>

              {submitting && (
                <div
                  className="ai-loading-banner"
                  role="status"
                  aria-live="polite"
                >
                  <span className="ai-spinner" aria-hidden="true" />
                  <div>
                    <strong>Analysing your resume...</strong>
                    <p className="field__hint">
                      Evaluating formatting, completeness, skills, projects, and
                      ATS compatibility. This usually takes 5 to 15 seconds.
                    </p>
                  </div>
                </div>
              )}

              <div>
                <button
                  type="submit"
                  className="btn btn--primary btn--full"
                  disabled={submitting || authBusy}
                >
                  {submitting ? "Analysing your resume..." : "Analyze Resume"}
                </button>
              </div>
            </>
          )}
        </form>
      )}

    <aside className="free-check-aside card" aria-label="What this review evaluates">
      <h2>5-category readiness check</h2>
      <p className="field__hint">
        Your resume is scored on a consistent 0–100 rubric tailored for Indian
        students and freshers.
      </p>
      <ol className="free-check-aside__list">
        <li>
          <span>01</span>
          <strong>Formatting &amp; Readability</strong>
        </li>
        <li>
          <span>02</span>
          <strong>Resume Content &amp; Completeness</strong>
        </li>
        <li>
          <span>03</span>
          <strong>Skills &amp; Keywords</strong>
        </li>
        <li>
          <span>04</span>
          <strong>Projects &amp; Achievements</strong>
        </li>
        <li>
          <span>05</span>
          <strong>ATS Compatibility</strong>
        </li>
      </ol>
      <div className="notice notice--primary">
        <p>
          Instant AI educational report — your submitted details and resume are
          stored securely per our Privacy Notice and deleted 30 days after
          delivery or earlier on request.
        </p>
      </div>
    </aside>
  </div>
  );
}
