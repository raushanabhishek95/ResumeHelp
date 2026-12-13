import type { Metadata } from "next";
import { FreeCheckForm } from "@/components/FreeCheckForm";
import {
  getFreeCheckServerAuth,
  toClientAuthSummary,
} from "@/lib/free-check-auth";

export const metadata: Metadata = {
  title: "AI-Powered Free Resume Check | ResumeHelp",
  description:
    "Upload your PDF or DOCX resume for an instant AI-powered 5-category educational readiness report on ResumeHelp.",
};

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
    <section className="section">
      <div className="container form-shell form-shell--wide">
        <div className="form-header">
          <p className="field__hint">Free Check • ₹0</p>
          <h1>ResumeHelp Free Check</h1>
          <p>
            Upload your PDF or DOCX resume to receive an instant 5-category
            educational readiness report powered by AI.
          </p>
          <div className="notice notice--primary" style={{ marginTop: "1rem" }}>
            <p>
              Our services are available for individuals aged 18 years and
              above. Sign in with your Google account to upload and check your
              resume (up to 2 free checks per day per Google account). Your
              details and resume are deleted 30 days after delivery or earlier on
              request, as explained in our Privacy Notice.
            </p>
          </div>
        </div>

        <FreeCheckForm initialAuth={initialAuth} initialAuthError={authError} />
      </div>
    </section>
  );
}
