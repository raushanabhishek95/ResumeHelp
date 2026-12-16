"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { AdminAnalyticsPayload } from "@/lib/admin-types";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

interface AdminSettingsSectionProps {
  adminEmail: string;
  analytics: AdminAnalyticsPayload | null;
}

export function AdminSettingsSection({
  adminEmail,
  analytics,
}: AdminSettingsSectionProps) {
  const router = useRouter();
  const [signingOut, setSigningOut] = useState<"local" | "global" | null>(null);
  const [message, setMessage] = useState("");

  const handleSignOut = async (scope: "local" | "global") => {
    setSigningOut(scope);
    setMessage("");
    try {
      const supabase = createSupabaseBrowserClient();
      await supabase.auth.signOut({ scope });
      router.refresh();
    } catch {
      setMessage("Could not end session. Please refresh and try again.");
    } finally {
      setSigningOut(null);
    }
  };

  const health = analytics?.systemHealth;

  return (
    <div className="rh-section-stack">
      <div className="rh-two-col">
        <div className="rh-card">
          <div className="rh-card__head">
            <div>
              <h2>Admin Profile &amp; Access Control</h2>
              <p className="rh-muted">
                Protected by Supabase Auth + server-side email allowlist
              </p>
            </div>
          </div>

          <div className="rh-kv-grid">
            <div>
              <span>Signed-in Admin</span>
              <strong>{adminEmail}</strong>
            </div>
            <div>
              <span>Access Model</span>
              <strong>Allowlisted Founder Admin (`ADMIN_EMAIL`)</strong>
            </div>
            <div>
              <span>Configured Allowlist Accounts</span>
              <strong>
                {health ? `${health.adminAllowlistCount} authorized` : "Loading..."}
              </strong>
            </div>
            <div>
              <span>Role Management</span>
              <strong>Single-role (RBAC table not enabled)</strong>
            </div>
          </div>

          <div className="rh-drawer__section" style={{ marginTop: "1rem" }}>
            <h3>Session Controls</h3>
            {message && (
              <div className="form-error-banner" role="alert">
                {message}
              </div>
            )}
            <div className="rh-inline-actions">
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                disabled={Boolean(signingOut)}
                onClick={() => handleSignOut("local")}
              >
                {signingOut === "local" ? "Signing out..." : "Sign Out This Browser"}
              </button>
              <button
                type="button"
                className="btn btn--danger btn--sm"
                disabled={Boolean(signingOut)}
                onClick={() => handleSignOut("global")}
              >
                {signingOut === "global"
                  ? "Revoking..."
                  : "Sign Out All Active Sessions"}
              </button>
            </div>
          </div>
        </div>

        <div className="rh-card">
          <div className="rh-card__head">
            <div>
              <h2>Integration &amp; Security Health</h2>
              <p className="rh-muted">
                Server-verified configuration booleans (no secrets exposed)
              </p>
            </div>
          </div>

          <div className="rh-health-list">
            <div className="rh-health-row">
              <span>Razorpay Checkout Mode</span>
              <span
                className={`status-pill status-pill--${
                  health?.razorpayMode === "live"
                    ? "paid"
                    : health?.razorpayMode === "test"
                    ? "pending"
                    : "failed"
                }`}
              >
                {health?.razorpayMode === "live"
                  ? "LIVE (rzp_live_)"
                  : health?.razorpayMode === "test"
                  ? "TEST (rzp_test_)"
                  : "Missing"}
              </span>
            </div>

            <div className="rh-health-row">
              <span>Razorpay Public &amp; Server Key Match</span>
              <span
                className={`status-pill status-pill--${
                  health?.razorpayKeysMatch ? "paid" : "failed"
                }`}
              >
                {health?.razorpayKeysMatch ? "Matched" : "Check Env Vars"}
              </span>
            </div>

            <div className="rh-health-row">
              <span>Supabase Service Role Configured</span>
              <span
                className={`status-pill status-pill--${
                  health?.supabaseConfigured ? "paid" : "failed"
                }`}
              >
                {health?.supabaseConfigured ? "Connected (Server-only)" : "Missing"}
              </span>
            </div>

            <div className="rh-health-row">
              <span>Gemini AI Resume Checker</span>
              <span
                className={`status-pill status-pill--${
                  health?.geminiConfigured ? "paid" : "failed"
                }`}
              >
                {health?.geminiConfigured ? "Configured (Server-only)" : "Missing"}
              </span>
            </div>

            <div className="rh-health-row">
              <span>Resumes Bucket Privacy</span>
              <span className="status-pill status-pill--paid">
                Private · 120s Signed URLs
              </span>
            </div>

            <div className="rh-health-row">
              <span>Payment Capture Enforcement</span>
              <span className="status-pill status-pill--paid">
                Server HMAC / Razorpay API Only
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
