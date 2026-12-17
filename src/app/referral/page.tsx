import type { Metadata } from "next";
import Link from "next/link";
import { ReferralDashboard } from "@/components/ReferralDashboard";
import { getAuthoritativeGoogleUser } from "@/lib/google-auth-server";
import { isReferralFeatureEnabled } from "@/lib/referral-server";

export const metadata: Metadata = {
  title: "Refer & Earn | ResumeHelp",
  description:
    "Share ResumeHelp with friends for 25% off their resume order and earn ₹50 to ₹100+ commission per verified order via UPI.",
  robots: {
    index: false,
    follow: true,
  },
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

interface ReferralPageProps {
  searchParams?: Promise<{ auth_error?: string }>;
}

export default async function ReferralPage({ searchParams }: ReferralPageProps) {
  const [auth, params] = await Promise.all([
    getAuthoritativeGoogleUser(),
    searchParams ? searchParams : Promise.resolve<{ auth_error?: string }>({}),
  ]);

  const authError =
    auth.status !== "authenticated" && params.auth_error
      ? AUTH_ERROR_MESSAGES[params.auth_error] ??
        "Google sign-in could not be completed. Please try again."
      : null;

  return (
    <section className="section">
      <div className="container form-shell form-shell--wide">
        <nav className="breadcrumb" aria-label="Breadcrumb">
          <Link href="/">Home</Link>
          <span aria-hidden="true">/</span>
          <span aria-current="page">Refer &amp; Earn</span>
        </nav>

        <div className="form-header">
          <p className="field__hint">Refer &amp; Earn • Instant Commission</p>
          <h1>ResumeHelp Referral Program</h1>
          <p>
            Give friends 25% off any ResumeHelp plan or add-on and earn ₹50
            (Standard), ₹100 (Premium), plus ₹15 per add-on straight to your UPI
            wallet.
          </p>
        </div>

        <ReferralDashboard
          initialStatus={auth.status}
          initialEmail={auth.email}
          initialAuthError={authError}
          referralEnabled={isReferralFeatureEnabled()}
        />
      </div>
    </section>
  );
}
