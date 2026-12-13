"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.08.73-2.47 1.16-4.22 1.16-3.24 0-5.99-2.19-6.97-5.13H1.02v3.14C3.03 21.15 7.21 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.03 14.02A7.18 7.18 0 0 1 4.65 12c0-.7.13-1.39.38-2.02V6.84H1.02A11.98 11.98 0 0 0 0 12c0 1.93.46 3.76 1.02 5.16l4.01-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.8 0 3.41.62 4.68 1.83l3.51-3.51C18.07 1.19 15.3 0 12 0 7.21 0 3.03 2.85 1.02 6.84l4.01 3.14c.98-2.94 3.73-5.23 6.97-5.23Z"
      />
    </svg>
  );
}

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
        const user = data.user;
        const appMeta = (user.app_metadata ?? {}) as Record<string, unknown>;
        const providers = Array.isArray(appMeta.providers)
          ? appMeta.providers
          : [];
        const hasGoogle =
          appMeta.provider === "google" ||
          providers.includes("google") ||
          Boolean(
            user.identities?.some((identity) => identity.provider === "google")
          );
        if (hasGoogle && user.email) {
          setSignedInEmail(user.email);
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
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/callback?next=/free-resume-check`,
          queryParams: {
            prompt: "select_account",
          },
        },
      });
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
        <GoogleIcon />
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
