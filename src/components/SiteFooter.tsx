import Link from "next/link";

export function SiteFooter() {
  return (
    <footer id="contact" className="site-footer">
      <div className="container site-footer__inner">
        <div className="site-footer__grid">
          <div className="site-footer__brand-col">
            <Link href="/" className="site-footer__logo">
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
            <p className="site-footer__tagline">
              Student-run resume preparation and free ATS readiness checking
              for college students and freshers. Operated from Patna, Bihar,
              India.
            </p>
            <p className="site-footer__contact">
              Support:{" "}
              <a
                href="mailto:ResumeHelpOfficial@proton.me"
                className="site-footer__inline-link"
              >
                ResumeHelpOfficial@proton.me
              </a>
            </p>
          </div>

          <div className="site-footer__col">
            <h2 className="site-footer__heading">Services</h2>
            <ul className="site-footer__list">
              <li>
                <Link href="/free-resume-check">Free Resume Check (₹0)</Link>
              </li>
              <li>
                <Link href="/order?plan=standard">Student Standard (₹249)</Link>
              </li>
              <li>
                <Link href="/order?plan=premium">Student Premium (₹699)</Link>
              </li>
              <li>
                <Link href="/#samples">Resume Samples</Link>
              </li>
              <li>
                <Link href="/#plans">Plans &amp; Add-ons</Link>
              </li>
              {process.env.NEXT_PUBLIC_REFERRAL_ENABLED === "true" && (
                <li>
                  <Link href="/referral">Refer &amp; Earn</Link>
                </li>
              )}
            </ul>
          </div>

          <div className="site-footer__col">
            <h2 className="site-footer__heading">Navigation</h2>
            <ul className="site-footer__list">
              <li>
                <Link href="/">Home</Link>
              </li>
              <li>
                <Link href="/#features">Features</Link>
              </li>
              <li>
                <Link href="/#how">How It Works</Link>
              </li>
              <li>
                <Link href="/#faq">FAQ</Link>
              </li>
              <li>
                <Link href="/about">About Us</Link>
              </li>
            </ul>
          </div>

          <div className="site-footer__col">
            <h2 className="site-footer__heading">Policies &amp; Support</h2>
            <ul className="site-footer__list">
              <li>
                <Link href="/contact">Contact Us</Link>
              </li>
              <li>
                <Link href="/privacy">Privacy Policy</Link>
              </li>
              <li>
                <Link href="/terms">Terms &amp; Conditions</Link>
              </li>
              <li>
                <Link href="/refund-policy">Refund &amp; Cancellation Policy</Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="site-footer__bottom">
          <p className="site-footer__copy">
            (c) 2026 ResumeHelp. All rights reserved.
          </p>
          <p className="site-footer__meta">
            Online delivery across India · Services for users aged 18+
          </p>
        </div>
      </div>
    </footer>
  );
}
