import Link from "next/link";
import { JsonLd } from "@/components/JsonLd";
import { buildPageMetadata, getLegalPageJsonLd } from "@/lib/seo";

const REFUND_TITLE = "Refund & 5-Day Revision Policy | ResumeHelp";

export const metadata = buildPageMetadata({
  title: REFUND_TITLE,
  description:
    "Review ResumeHelp's pre-start full refund rules, 5-day free error correction, 1 small fix for Student Standard (₹249), and 1 revision for Premium (₹699).",
  path: "/refund-policy",
});

export default function RefundPolicyPage() {
  return (
    <>
      <JsonLd
        data={getLegalPageJsonLd(
          REFUND_TITLE,
          "/refund-policy",
          "Refund & Revision Policy"
        )}
      />

      <section className="section">
        <div className="container">
          <nav className="breadcrumb" aria-label="Breadcrumb">
            <Link href="/">Home</Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page">Refund &amp; Revision Policy</span>
          </nav>

          <article className="card legal-doc">
            <h1>Refund &amp; Revision Policy</h1>
            <p>
              I aim to provide clear and carefully prepared resumes based on the
              information you share with me.
            </p>

            <ol>
              <li>
                Before work starts: a full refund is available if you cancel
                your order.
              </li>
              <li>
                After delivery: refunds are not given, but I will correct
                genuine errors on my side for free within 5 days.
              </li>
              <li>
                Student Standard (₹249): includes one small fix, covering minor
                corrections such as spelling mistakes, formatting adjustments or
                corrections to existing details.
              </li>
              <li>
                Student Premium (₹699): includes one revision to address
                reasonable changes or corrections to the prepared resume.
              </li>
              <li>
                Revision deadline: you must request your included small fix or
                revision within 5 days of delivery.
              </li>
              <li>
                Incorrect or missing information: you are responsible for
                providing accurate information. Changes resulting from new or
                incorrect information supplied after preparation may require
                additional work.
              </li>
              <li>
                Delivery delays: if I cannot deliver within the stated
                timeframe, I&apos;ll inform you and discuss an appropriate
                resolution.
              </li>
              <li>
                How to request a refund or revision: contact me at{" "}
                <a href="mailto:ResumeHelpOfficial@proton.me">
                  ResumeHelpOfficial@proton.me
                </a>{" "}
                with your order details and a description of your concern.
              </li>
            </ol>

            <p>
              This policy does not limit any rights or remedies available to
              customers under applicable Indian consumer-protection laws.
            </p>
            <p className="legal-doc__signoff">ResumeHelp</p>

            <p className="field__hint" style={{ marginTop: "1.5rem" }}>
              Related: <Link href="/privacy">Privacy Notice</Link> •{" "}
              <Link href="/free-resume-check">Free Resume Check</Link> •{" "}
              <Link href="/order">Order Resume</Link>
            </p>
          </article>
        </div>
      </section>
    </>
  );
}
