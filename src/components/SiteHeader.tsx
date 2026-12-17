"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { isGoogleAuthenticatedUser } from "@/lib/google-auth";
import {
  createSupabaseBrowserClient,
  signInWithGoogleOAuth,
} from "@/lib/supabase/browser";

import { REFERRAL_CODE_REGEX } from "@/lib/validation";

export function SiteHeader() {
  const pathname = usePathname();
  const isHome = pathname === "/";

  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [activeHash, setActiveHash] = useState<string>("");
  const [signedInEmail, setSignedInEmail] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    setMenuOpen(false);
    if (process.env.NEXT_PUBLIC_REFERRAL_ENABLED !== "true") return;
    try {
      const refParam = new URLSearchParams(window.location.search)
        .get("ref")
        ?.trim()
        .toUpperCase();
      if (refParam && REFERRAL_CODE_REGEX.test(refParam)) {
        window.sessionStorage.setItem("rh_referral_code", refParam);
      }
    } catch {
      // Ignore storage access restrictions
    }
  }, [pathname]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
      }
    };
    const onResize = () => {
      if (window.innerWidth >= 900) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", onResize);
    };
  }, []);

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
      // Ignore in contexts without public Supabase env vars
    }
    return () => {
      active = false;
    };
  }, [pathname]);

  useEffect(() => {
    if (!isHome || !("IntersectionObserver" in window)) {
      setActiveHash("");
      return;
    }

    const targets = ["#features", "#plans", "#samples", "#faq"]
      .map((id) => document.querySelector(id))
      .filter((el): el is Element => Boolean(el));

    if (targets.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActiveHash(`#${entry.target.id}`);
          }
        }
      },
      { rootMargin: "-28% 0px -56% 0px" }
    );

    targets.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [isHome]);

  const handleHeaderSignIn = async () => {
    if (authBusy) return;
    setAuthBusy(true);
    try {
      const { error } = await signInWithGoogleOAuth("/free-resume-check");
      if (error) {
        setAuthBusy(false);
        window.location.href = "/free-resume-check";
      }
    } catch {
      setAuthBusy(false);
      window.location.href = "/free-resume-check";
    }
  };

  return (
    <header className={`site-header${scrolled ? " is-scrolled" : ""}`}>
      <div className="container site-header__inner">
        <Link href="/" className="site-logo">
          <span className="site-logo__mark" aria-hidden="true">
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <polyline points="14 2 14 8 20 8" />
              <line x1="8" y1="13" x2="16" y2="13" />
              <line x1="8" y1="17" x2="13" y2="17" />
            </svg>
          </span>
          <span>ResumeHelp</span>
        </Link>

        <button
          type="button"
          className={`nav-toggle${menuOpen ? " is-open" : ""}`}
          aria-expanded={menuOpen}
          aria-controls="primary-nav"
          aria-label="Toggle navigation menu"
          onClick={() => setMenuOpen((prev) => !prev)}
        >
          <span className="nav-toggle__bar" aria-hidden="true" />
          <span className="nav-toggle__bar" aria-hidden="true" />
          <span className="nav-toggle__bar" aria-hidden="true" />
        </button>

        <nav
          id="primary-nav"
          className={`site-nav${menuOpen ? " is-open" : ""}`}
          aria-label="Main navigation"
        >
          <ul className="site-nav__list">
            <li>
              <Link
                href={isHome ? "#features" : "/#features"}
                className={`site-nav__link${isHome && activeHash === "#features" ? " is-active" : ""}`}
                onClick={() => setMenuOpen(false)}
              >
                Features
              </Link>
            </li>
            <li>
              <Link
                href={isHome ? "#samples" : "/#samples"}
                className={`site-nav__link${isHome && activeHash === "#samples" ? " is-active" : ""}`}
                onClick={() => setMenuOpen(false)}
              >
                Samples
              </Link>
            </li>
            <li>
              <Link
                href={isHome ? "#plans" : "/#plans"}
                className={`site-nav__link${isHome && activeHash === "#plans" ? " is-active" : ""}`}
                onClick={() => setMenuOpen(false)}
              >
                Pricing
              </Link>
            </li>
            <li>
              <Link
                href="/free-resume-check"
                className={`site-nav__link${pathname === "/free-resume-check" ? " is-active" : ""}`}
                onClick={() => setMenuOpen(false)}
              >
                Free Check
              </Link>
            </li>
            {process.env.NEXT_PUBLIC_REFERRAL_ENABLED === "true" && (
              <li>
                <Link
                  href="/referral"
                  className={`site-nav__link${pathname === "/referral" ? " is-active" : ""}`}
                  onClick={() => setMenuOpen(false)}
                >
                  Refer &amp; Earn
                </Link>
              </li>
            )}
            <li>
              <Link
                href={isHome ? "#faq" : "/#faq"}
                className={`site-nav__link${isHome && activeHash === "#faq" ? " is-active" : ""}`}
                onClick={() => setMenuOpen(false)}
              >
                FAQ
              </Link>
            </li>
            <li className="site-nav__auth-item">
              {signedInEmail ? (
                <Link
                  href="/free-resume-check"
                  className="site-nav__link site-nav__account"
                  title={`Signed in as ${signedInEmail}`}
                  onClick={() => setMenuOpen(false)}
                >
                  <span className="site-nav__status-dot" aria-hidden="true" />
                  Account
                </Link>
              ) : (
                <button
                  type="button"
                  className="site-nav__link site-nav__signin"
                  onClick={handleHeaderSignIn}
                  disabled={authBusy}
                >
                  {authBusy ? "Connecting..." : "Sign in"}
                </button>
              )}
            </li>
            <li className="site-nav__cta-item">
              <Link
                href="/order"
                className="btn btn--primary btn--nav site-nav__cta"
                onClick={() => setMenuOpen(false)}
              >
                Get My Resume
              </Link>
            </li>
          </ul>
        </nav>
      </div>
    </header>
  );
}
