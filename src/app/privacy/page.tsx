import Link from "next/link";
import { JsonLd } from "@/components/JsonLd";
import { buildPageMetadata, getLegalPageJsonLd } from "@/lib/seo";

const PRIVACY_TITLE = "Privacy Policy & Data Protection | ResumeHelp";
const PRIVACY_DESCRIPTION =
  "Learn how ResumeHelp handles resume uploads via Supabase, Gemini AI, and Razorpay, Google AdSense cookie opt-outs, and 30-day file deletion.";

export const metadata = buildPageMetadata({
  title: PRIVACY_TITLE,
  description: PRIVACY_DESCRIPTION,
  path: "/privacy",
});

export default function PrivacyPage() {
  return (
    <>
      <JsonLd
        data={getLegalPageJsonLd(PRIVACY_TITLE, "/privacy", "Privacy Policy", {
          description: PRIVACY_DESCRIPTION,
          dateModified: "2026-12-17",
        })}
      />

      <section className="section">
        <div className="container">
          <nav className="breadcrumb" aria-label="Breadcrumb">
            <Link href="/">Home</Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page">Privacy Policy</span>
          </nav>

          <article className="card legal-doc">
            <h1>Privacy Policy</h1>
            <p className="field__hint">Last updated: 17 December 2026</p>
            <p>
              ResumeHelp (&ldquo;we&rdquo;, &ldquo;our&rdquo;, or &ldquo;us&rdquo;), operated from
              Patna, Bihar, India at{" "}
              <a href="https://resumehelp.in">https://resumehelp.in</a>, respects
              your privacy. This Privacy Policy explains what information we
              collect, how it is processed across our service tools, payment
              gateway, authentication, and advertising partners, and how you can
              control or delete your data.
            </p>

            <h2>1. Information We Collect</h2>
            <ul>
              <li>
                <strong>Order &amp; Free Check Details:</strong> Full name,
                email address, WhatsApp number, target job role, optional notes
                or requirements, and (for paid orders) your college/university,
                degree/specialisation, graduation year, career status, selected
                plan, and add-ons.
              </li>
              <li>
                <strong>Uploaded Resumes:</strong> PDF, DOC, or DOCX resume
                files submitted through our order or free-check forms.
              </li>
              <li>
                <strong>Google Sign-In Information (Free Resume Check):</strong>{" "}
                When you sign in with Google to use the Free Resume Check, we
                receive your Google account email address, display name, and
                account authentication status via Supabase Authentication to
                verify your session and track the daily limit of 2 free checks
                per day.
              </li>
              <li>
                <strong>Payment Metadata:</strong> Payment status, Razorpay
                Order ID, Razorpay Payment ID, and payment confirmation
                timestamp. We do not collect or store raw debit/credit card
                numbers, CVVs, netbanking passwords, or UPI PINs.
              </li>
            </ul>

            <h2>2. How We Use Your Information</h2>
            <ul>
              <li>
                To run automated educational resume readiness checks (Free
                Resume Check) and prevent daily quota abuse.
              </li>
              <li>
                To draft, review, fact-check, prepare, and deliver paid resume
                orders in PDF and editable Word formats.
              </li>
              <li>
                To coordinate order support, revisions, or Student Premium calls
                on WhatsApp or email.
              </li>
              <li>
                To verify online payments, process approved cancellations or
                refunds, and maintain basic accounting records.
              </li>
            </ul>

            <h2>3. AI Tools, Supabase, Vercel &amp; Third-Party Processors</h2>
            <p>
              We do not sell your personal information. Your data is processed
              only by infrastructure and service providers needed to run
              ResumeHelp:
            </p>
            <ul>
              <li>
                <strong>Supabase:</strong> Stores order and free-check database
                records, manages Google OAuth sessions and daily free-check quota
                metadata, and holds uploaded resumes in a private storage bucket
                accessible only to authorized server processes via short-lived
                signed URLs.
              </li>
              <li>
                <strong>Google Gemini API &amp; AI Writing Tools:</strong>{" "}
                Free Resume Check uploads are processed automatically via the
                Google Gemini API to generate an educational 5-category score
                and improvement summary. Paid orders use AI writing tools for
                drafting assistance, followed by personal review and
                fact-checking.
              </li>
              <li>
                <strong>Razorpay:</strong> Online payments via UPI, Cards, and
                NetBanking are processed securely by Razorpay. Payment credentials
                you enter inside the Razorpay checkout modal are handled directly
                by Razorpay under their privacy and security policies.
              </li>
              <li>
                <strong>Vercel:</strong> Hosts the website and serverless API
                routes.
              </li>
            </ul>

            <h2>4. Google AdSense &amp; Third-Party Advertising Cookies</h2>
            <p>
              ResumeHelp displays advertisements served by{" "}
              <strong>Google AdSense</strong> and may work with Google and
              other advertising partners:
            </p>
            <ul>
              <li>
                Third-party vendors, including Google, use cookies to serve ads
                based on a user&apos;s prior visits to{" "}
                <strong>resumehelp.in</strong> or other websites on the
                Internet.
              </li>
              <li>
                Google&apos;s use of advertising cookies enables Google and its
                partners to serve ads to users based on their visits to our site
                and/or other sites on the Internet.
              </li>
              <li>
                <strong>Opting Out of Personalized Advertising:</strong> You may
                opt out of personalized advertising by visiting Google{" "}
                <a
                  href="https://myadcenter.google.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Ads Settings
                </a>{" "}
                or{" "}
                <a
                  href="https://g.co/privacytools"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  g.co/privacytools
                </a>
                . You can also opt out of some third-party vendors&apos; uses of
                cookies for personalized advertising by visiting{" "}
                <a
                  href="https://www.aboutads.info/choices/"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  www.aboutads.info/choices
                </a>
                .
              </li>
              <li>
                <strong>Essential Session Cookies:</strong> Essential cookies may
                be stored in your browser solely to keep authentication
                sessions active when signing in with Google or accessing
                authorized pages.
              </li>
            </ul>

            <h2>5. Data Storage, Retention &amp; Deletion</h2>
            <p>
              Uploaded resume files and attachments (including those submitted
              through Free Resume Check and paid orders) are deleted from private
              cloud storage <strong>30 days after delivery</strong>, or earlier
              upon your request. Basic order details, invoice/tax summaries, and
              Razorpay payment reference records may be retained longer where
              reasonably required for tax, accounting, fraud prevention, or
              applicable Indian legal obligations.
            </p>
            <p>
              To request early deletion of eligible personal information or
              uploaded files, email{" "}
              <a href="mailto:ResumeHelpOfficial@proton.me">
                ResumeHelpOfficial@proton.me
              </a>{" "}
              from the email address used for your submission.
            </p>

            <h2>6. Age Requirement</h2>
            <p>
              ResumeHelp services are intended strictly for users aged{" "}
              <strong>18 years or above</strong>.
            </p>

            <h2>7. Contact &amp; Privacy Requests</h2>
            <p>
              For privacy questions, cookie inquiries, or data deletion
              requests, contact{" "}
              <a href="mailto:ResumeHelpOfficial@proton.me">
                ResumeHelpOfficial@proton.me
              </a>{" "}
              (ResumeHelp, Patna, Bihar, India).
            </p>

            <p className="legal-doc__signoff">ResumeHelp · Patna, Bihar, India</p>

            <p className="field__hint" style={{ marginTop: "1.5rem" }}>
              Related: <Link href="/terms">Terms &amp; Conditions</Link> •{" "}
              <Link href="/refund-policy">Refund &amp; Cancellation Policy</Link>{" "}
              • <Link href="/contact">Contact Us</Link>
            </p>
          </article>
        </div>
      </section>
    </>
  );
}
