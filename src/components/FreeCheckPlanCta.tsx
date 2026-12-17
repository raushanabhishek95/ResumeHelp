"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { GoogleMark } from "@/components/GoogleMark";
import { isGoogleAuthenticatedUser } from "@/lib/google-auth";
import {
  createSupabaseBrowserClient,
  signInWithGoogleOAuth,
} from "@/lib/supabase/browser";

export function FreeCheckPlanCta() {
  const [signedInEmail, setSignedInEmail] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [authError, setAuthError] = useState("");

  useEffect(() => {
    let active = true;
    try {
      const supabase = createSupabaseBrowserClient();
      supabase.auth.getUser().then(({ data }) => {
        if (!active || !data.user) return;
        if (isGoogleAuthenticatedUser(data.user) && data.user.email) {
          setSignedInEmail(data.user.email);
        }
      });
    } catch {
      // Ignore if env not present in static contexts
    }

    return () => {
      active = false;
    };
  }, []);

  const handleGoogleSignIn = async () => {
    if (busy) return;
    setAuthError("");
    setBusy(true);
    try {
      const { error } = await signInWithGoogleOAuth("/free-resume-check");
      if (error) {
        setAuthError(
          error.message || "Could not connect to Google. Please try again."
        );
        setBusy(false);
      }
    } catch {
      setAuthError("Could not connect to Google. Please try again.");
      setBusy(false);
    }
  };

  if (signedInEmail) {
    return (
      <div className="pricing-card__cta">
        <Link href="/free-resume-check" className="btn btn--secondary btn--full">
          Check Resume Score Free
        </Link>
        <p className="field__hint" style={{ marginTop: "0.5rem" }}>
          Signed in as {signedInEmail}
        </p>
      </div>
    );
  }

  return (
    <div className="pricing-card__cta">
      <button
        type="button"
        className="btn google-gate__btn btn--full"
        onClick={handleGoogleSignIn}
        disabled={busy}
      >
        <GoogleMark />
        <span>
          {busy
            ? "Connecting to Google..."
            : "Sign in with Google to Check Free"}
        </span>
      </button>
      {authError ? (
        <p className="field__error" style={{ marginTop: "0.5rem" }} role="alert">
          {authError}
        </p>
      ) : (
        <p className="field__hint" style={{ marginTop: "0.5rem" }}>
          Up to 2 free AI checks per day per Google account.
        </p>
      )}
    </div>
  );
}
