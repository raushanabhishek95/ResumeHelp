import Link from "next/link";
import { FreeCheckForm } from "@/components/FreeCheckForm";
import { JsonLd } from "@/components/JsonLd";
import {
  getFreeCheckServerAuth,
  toClientAuthSummary,
} from "@/lib/free-check-auth";
import { buildPageMetadata, getFreeCheckJsonLd } from "@/lib/seo";

export const metadata = buildPageMetadata({
  title: "Free ATS Resume Checker & Score for Freshers | ResumeHelp",
  description:
    "Check your resume ATS score for free. Upload a PDF or DOCX resume for a 5-category readiness report and practical improvement suggestions for students.",
  path: "/free-resume-check",
});

export const dynamic = "force-dynamic";

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  google_cancelled:
    "Google sign-in was cancelled. Please sign in with your Google account to continue.",
  missing_code:
    "Google sign-in could not be completed. Please try signing in again.",
  exchange_failed:
    "We could not verify your Google session. Please try signing in again.",
  callback_error:
    "An unexpected authentication error occurred. Please try signing in again.",
};

interface FreeResumeCheckPageProps {
  searchParams?: Promise<{ auth_error?: string }>;
}

export default async function FreeResumeCheckPage({
  searchParams,
}: FreeResumeCheckPageProps) {
  const [serverAuth, params] = await Promise.all([
    getFreeCheckServerAuth(),
    searchParams ? searchParams : Promise.resolve<{ auth_error?: string }>({}),
  ]);

  const initialAuth = toClientAuthSummary(serverAuth);
  const authError =
    serverAuth.status !== "authenticated" && params.auth_error
      ? AUTH_ERROR_MESSAGES[params.auth_error] ??
        "Google sign-in could not be completed. Please try again."
      : null;

  return (
    <>
      <JsonLd data={getFreeCheckJsonLd()} />

      <section className="section">
        <div className="container form-shell form-shell--wide">
          <nav className="breadcrumb" aria-label="Breadcrumb">
            <Link href="/">Home</Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page">Free Resume Check</span>
          </nav>

          <div className="form-header">
            <p className="field__hint">Free Check • ₹0</p>
            <h1>ResumeHelp Free Check</h1>
            <p>
              Check your resume readiness score for free. Upload a PDF or DOCX
              resume for a 5-category ATS compatibility assessment, keyword
              review, and clear improvement suggestions.
            </p>
            <div className="notice notice--primary" style={{ marginTop: "1rem" }}>
              <p>
                Our services are available for individuals aged 18 years and
                above. Sign in with your Google account to upload and check your
                resume (up to 2 free checks per day per Google account). Your
                details and resume are deleted 30 days after delivery or earlier
                on request, as explained in our{" "}
                <Link href="/privacy">Privacy Notice</Link>.
              </p>
            </div>
          </div>

          <FreeCheckForm initialAuth={initialAuth} initialAuthError={authError} />

          <section className="card seo-guide" aria-labelledby="free-check-criteria-title">
            <h2 id="free-check-criteria-title">
              What this free ATS resume checker reviews
            </h2>
            <p>
              Designed for Indian college students and freshers applying for
              internships or entry-level jobs, the assessment reviews formatting
              and structure alongside project impact so you can spot weak areas
              before applying.
            </p>
            <ul className="seo-guide__list">
              <li>
                <strong>Formatting &amp; Readability:</strong> Section spacing,
                heading clarity, bullet density, and recruiter scan speed.
              </li>
              <li>
                <strong>Resume Content &amp; Completeness:</strong> Presence of
                contact details, education history, skills, and project context.
              </li>
              <li>
                <strong>Skills &amp; Keywords:</strong> Alignment between your
                listed technical or domain skills and your target job role.
              </li>
              <li>
                <strong>Projects &amp; Achievements:</strong> Clear explanation
                of what you built, tools used, and measurable or concrete results.
              </li>
              <li>
                <strong>ATS Compatibility:</strong> Plain structure and standard
                headings that Applicant Tracking Systems parse reliably.
              </li>
            </ul>
            <p className="field__hint">
              This educational assessment highlights practical improvements and
              does not guarantee ATS shortlisting or interview calls. Want a
              personally written resume instead? Compare{" "}
              <Link href="/#samples">fresher resume samples</Link>, order{" "}
              <Link href="/order?plan=standard">Student Standard (₹249)</Link>,
              or choose{" "}
              <Link href="/order?plan=premium">Student Premium (₹699)</Link>.
            </p>
          </section>
        </div>
      </section>
    </>
  );
}
