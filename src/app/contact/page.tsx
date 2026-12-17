import Link from "next/link";
import { JsonLd } from "@/components/JsonLd";
import { buildPageMetadata, getLegalPageJsonLd } from "@/lib/seo";

const CONTACT_TITLE = "Contact Us & Support | ResumeHelp";
const CONTACT_DESCRIPTION =
  "Contact ResumeHelp (Patna, Bihar, India) for resume orders, Razorpay payment verification, refund requests, revisions, or privacy data deletion.";

export const metadata = buildPageMetadata({
  title: CONTACT_TITLE,
  description: CONTACT_DESCRIPTION,
  path: "/contact",
});

export default function ContactPage() {
  return (
    <>
      <JsonLd
        data={getLegalPageJsonLd(CONTACT_TITLE, "/contact", "Contact Us", {
          description: CONTACT_DESCRIPTION,
        })}
      />

      <section className="section">
        <div className="container">
          <nav className="breadcrumb" aria-label="Breadcrumb">
            <Link href="/">Home</Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page">Contact Us</span>
          </nav>

          <article className="card legal-doc">
            <h1>Contact Us</h1>
            <p>
              Need help with an order, Razorpay payment check, 5-day fix or
              revision, 10% group offer, or data deletion request? Reach out
              directly by email using the details below.
            </p>

            <h2>Official Support &amp; Grievance Contact</h2>
            <ul>
              <li>
                <strong>Service Name:</strong> ResumeHelp
              </li>
              <li>
                <strong>Operating Location:</strong> Patna, Bihar, India
                (services delivered online across India)
              </li>
              <li>
                <strong>Support Email:</strong>{" "}
                <a href="mailto:ResumeHelpOfficial@proton.me">
                  ResumeHelpOfficial@proton.me
                </a>
              </li>
              <li>
                <strong>Typical Response Time:</strong> Within 24–48 hours on
                working days (may vary slightly during university exam periods).
              </li>
            </ul>

            <h2>What to Include in Your Email</h2>
            <ul>
              <li>
                <strong>For Paid Orders / Payment Verification:</strong> Your full
                name, order email, Order ID, and Razorpay Payment ID (if
                applicable).
              </li>
              <li>
                <strong>For Revisions / Cancellations / Refunds:</strong> Your
                Order ID and requested changes or cancellation reason within our{" "}
                <Link href="/refund-policy">Refund &amp; Cancellation Policy</Link>
                .
              </li>
              <li>
                <strong>For Privacy / Resume Deletion:</strong> Send your
                request from the email used during submission so we can verify
                and remove your uploaded resume file from storage.
              </li>
              <li>
                <strong>For Student Premium Calls:</strong> After checkout,
                WhatsApp details entered on your order form are used only to
                confirm your 15–20 minute call slot and deliver order updates.
              </li>
            </ul>

            <p className="legal-doc__signoff">ResumeHelp · Patna, Bihar, India</p>

            <p className="field__hint" style={{ marginTop: "1.5rem" }}>
              Related: <Link href="/about">About Us</Link> •{" "}
              <Link href="/terms">Terms &amp; Conditions</Link> •{" "}
              <Link href="/privacy">Privacy Policy</Link> •{" "}
              <Link href="/refund-policy">Refund &amp; Cancellation Policy</Link>
            </p>
          </article>
        </div>
      </section>
    </>
  );
}
