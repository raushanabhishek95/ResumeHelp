import Link from "next/link";

export function SiteFooter() {
  return (
    <footer id="contact" className="site-footer">
      <div className="container site-footer__inner">
        <p className="site-footer__brand">ResumeHelp</p>
        <p className="site-footer__tagline">
          Helping college students and freshers present their skills, education
          and experience with confidence. Operated from Patna, Bihar, India.
        </p>
        <p className="site-footer__contact">
          Contact: Email{" "}
          <a
            href="mailto:ResumeHelpOfficial@proton.me"
            className="site-footer__inline-link"
          >
            ResumeHelpOfficial@proton.me
          </a>
        </p>

        <nav className="site-footer__nav" aria-label="Footer navigation">
          <ul className="site-footer__links">
            <li>
              <Link href="/">Home</Link>
            </li>
            <li>
              <Link href="/about">About Us</Link>
            </li>
            <li>
              <Link href="/#plans">Plans</Link>
            </li>
            <li>
              <Link href="/#samples">Samples</Link>
            </li>
            <li>
              <Link href="/order">Order</Link>
            </li>
            <li>
              <Link href="/free-resume-check">Free Check</Link>
            </li>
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
        </nav>

        <p className="site-footer__copy">(c) 2026 ResumeHelp. All rights reserved.</p>
      </div>
    </footer>
  );
}
