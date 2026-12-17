import Link from "next/link";
import { JsonLd } from "@/components/JsonLd";
import { buildPageMetadata, getLegalPageJsonLd } from "@/lib/seo";

const REFUND_TITLE =
  "Refund, Cancellation & 5-Day Revision Policy | ResumeHelp";
const REFUND_DESCRIPTION =
  "Review ResumeHelp cancellation rules, Razorpay refund timelines, 5-day free error correction, 1 small fix (₹249), and 1 revision (₹699).";

export const metadata = buildPageMetadata({
  title: REFUND_TITLE,
  description: REFUND_DESCRIPTION,
  path: "/refund-policy",
});

export default function RefundPolicyPage() {
  return (
    <>
      <JsonLd
        data={getLegalPageJsonLd(
          REFUND_TITLE,
          "/refund-policy",
          "Refund & Cancellation Policy",
          {
            description: REFUND_DESCRIPTION,
            dateModified: "2026-12-17",
          }
        )}
      />

      <section className="section">
        <div className="container">
          <nav className="breadcrumb" aria-label="Breadcrumb">
            <Link href="/">Home</Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page">Refund &amp; Cancellation Policy</span>
          </nav>

          <article className="card legal-doc">
            <h1>Refund, Cancellation &amp; Revision Policy</h1>
            <p className="field__hint">Last updated: 17 December 2026</p>
            <p>
              We aim to deliver clear, carefully prepared resumes and optional
              career documents based strictly on the information you share with
              us. Because each resume order involves personalised human review
              and drafting, please read these cancellation, refund, and
              revision terms before completing payment.
            </p>

            <h2>1. Order Cancellation &amp; Refunds</h2>
            <ol>
              <li>
                <strong>Before Work Starts (Full Refund):</strong> You may
                cancel a paid order for a full refund if you contact us before
                resume drafting begins or, for Student Premium, before your
                scheduled personal call takes place.
              </li>
              <li>
                <strong>Once Work Has Started or After Delivery:</strong> Once
                human review, call preparation, or drafting has started, or
                after your final PDF and Word files are delivered, orders are
                non-refundable. However, genuine errors or omissions on our part
                compared to the information you provided will be corrected free
                of charge within <strong>5 days of delivery</strong>.
              </li>
              <li>
                <strong>Add-ons (₹99 Each):</strong> LinkedIn Headline &amp;
                Summary (₹99) and Cover Letter Template (₹99) add-ons follow the
                same pre-start cancellation and 5-day post-delivery genuine
                error correction rules as the base resume order.
              </li>
              <li>
                <strong>Failed or Duplicate Payments:</strong> If a Razorpay
                checkout attempt fails after funds are debited, or if you were
                charged twice for the same order, banks and Razorpay normally
                auto-reverse failed debits under standard banking cycles. For
                duplicate confirmed payments or reconciliation help, email{" "}
                <a href="mailto:ResumeHelpOfficial@proton.me">
                  ResumeHelpOfficial@proton.me
                </a>{" "}
                with your Order ID and Razorpay Payment ID.
              </li>
              <li>
                <strong>Refund Processing Timeline:</strong> Once a refund or
                cancellation is approved, it is initiated via Razorpay back to
                your original payment method (UPI, card, or bank account) and
                typically settles within <strong>5–7 business days</strong>,
                depending on your bank or UPI provider.
              </li>
            </ol>

            <h2>2. Revisions, Small Fixes &amp; Turnaround</h2>
            <ol>
              <li>
                <strong>Student Standard (₹249):</strong> Delivered within 3
                days of receiving complete information and payment confirmation.
                Includes <strong>one small fix</strong> covering minor
                corrections such as spelling errors, formatting adjustments, or
                updating an existing detail.
              </li>
              <li>
                <strong>Student Premium (₹699):</strong> Includes a 15–20 minute
                personal call via WhatsApp or Google Meet at a confirmed slot,
                with delivery within 3 days after the call. Includes{" "}
                <strong>one revision</strong> for reasonable changes or
                adjustments to the prepared draft. If you miss a scheduled call,
                we will reschedule once; repeated missed calls may delay
                delivery.
              </li>
              <li>
                <strong>5-Day Request Window:</strong> Included small fixes,
                revisions, or error-correction requests must be submitted within{" "}
                <strong>5 days of delivery</strong>.
              </li>
              <li>
                <strong>Incorrect or New Information:</strong> You are
                responsible for providing accurate details at order submission.
                Major rewrites or additions arising from brand-new background
                information supplied after preparation may require a separate
                order.
              </li>
              <li>
                <strong>Delivery Delays:</strong> Delivery may occasionally take
                longer during founder university exam periods; if any delay is
                expected, we will inform you proactively and agree on an
                appropriate resolution or pre-start cancellation if preferred.
              </li>
            </ol>

            <h2>3. How to Request Cancellation, Refund, or Revision</h2>
            <p>
              Email{" "}
              <a href="mailto:ResumeHelpOfficial@proton.me">
                ResumeHelpOfficial@proton.me
              </a>{" "}
              with your Order ID, registered email address, Razorpay payment
              reference (if applicable), and a brief description of your
              request.
            </p>
            <p>
              This policy does not limit any statutory rights or remedies
              available to consumers under applicable Indian consumer-protection
              laws.
            </p>
            <p className="legal-doc__signoff">ResumeHelp · Patna, Bihar, India</p>

            <p className="field__hint" style={{ marginTop: "1.5rem" }}>
              Related: <Link href="/terms">Terms &amp; Conditions</Link> •{" "}
              <Link href="/privacy">Privacy Policy</Link> •{" "}
              <Link href="/contact">Contact Us</Link>
            </p>
          </article>
        </div>
      </section>
    </>
  );
}
