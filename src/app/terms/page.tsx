import Link from "next/link";
import { JsonLd } from "@/components/JsonLd";
import { buildPageMetadata, getLegalPageJsonLd } from "@/lib/seo";

const TERMS_TITLE = "Terms & Conditions | ResumeHelp";
const TERMS_DESCRIPTION =
  "Read the Terms & Conditions for using ResumeHelp's Free Resume Check and paid student/fresher resume writing services, Razorpay payments, and revision terms.";

export const metadata = buildPageMetadata({
  title: TERMS_TITLE,
  description: TERMS_DESCRIPTION,
  path: "/terms",
});

export default function TermsPage() {
  return (
    <>
      <JsonLd
        data={getLegalPageJsonLd(TERMS_TITLE, "/terms", "Terms & Conditions", {
          description: TERMS_DESCRIPTION,
          dateModified: "2026-12-17",
        })}
      />

      <section className="section">
        <div className="container">
          <nav className="breadcrumb" aria-label="Breadcrumb">
            <Link href="/">Home</Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page">Terms &amp; Conditions</span>
          </nav>

          <article className="card legal-doc">
            <h1>Terms &amp; Conditions</h1>
            <p className="field__hint">Last updated: 17 December 2026</p>
            <p>
              These Terms &amp; Conditions govern your access to and use of{" "}
              <a href="https://resumehelp.in">https://resumehelp.in</a>{" "}
              (&ldquo;ResumeHelp&rdquo;), operated from Patna, Bihar, India. By
              using the Free Resume Check or placing a paid resume order, you
              agree to these terms.
            </p>

            <h2>1. Eligibility</h2>
            <p>
              Our services are available strictly to individuals aged{" "}
              <strong>18 years or above</strong>. By submitting a form or
              placing an order, you confirm that you meet this age requirement.
            </p>

            <h2>2. Services Provided</h2>
            <ul>
              <li>
                <strong>Free Resume Check (₹0):</strong> Requires Google Sign-In
                and provides an instant, AI-generated educational readiness
                report across 5 categories, limited to{" "}
                <strong>2 free checks per day per Google account</strong> (IST).
              </li>
              <li>
                <strong>Student Standard (₹249):</strong> AI-assisted resume
                drafting with personal review and fact-checking against your
                submitted details, delivered in PDF and editable Word formats
                within 3 days of complete details and payment confirmation,
                including 1 small fix within 5 days of delivery.
              </li>
              <li>
                <strong>Student Premium (₹699):</strong> Everything in Student
                Standard plus a 15–20 minute personal call via WhatsApp or Google
                Meet at a confirmed slot, delivered within 3 days after your
                call, including 1 revision within 5 days of delivery.
              </li>
              <li>
                <strong>Optional Add-ons (₹99 each):</strong> LinkedIn Headline
                &amp; Summary and editable Cover Letter Template selectable in
                the order form.
              </li>
              <li>
                <strong>Group Offer:</strong> Friends ordering 3 or more
                eligible paid plans together can request a 10% discount by
                emailing{" "}
                <a href="mailto:ResumeHelpOfficial@proton.me">
                  ResumeHelpOfficial@proton.me
                </a>{" "}
                before submitting orders.
              </li>
            </ul>

            <h2>3. Accurate Information &amp; Ethical Policy</h2>
            <p>
              You are responsible for ensuring that all education history,
              skills, projects, certifications, and contact information you
              submit are truthful and accurate. ResumeHelp does not invent fake
              work experience, internships, skills, or credentials.
            </p>

            <h2>4. No Job, Interview, or ATS Guarantees</h2>
            <p>
              Resume writing and AI readiness reports are educational and
              professional presentation services. We make{" "}
              <strong>no guarantee</strong> of job placement, interview calls,
              recruiter shortlisting, salary outcomes, or acceptance/ranking by
              any third-party Applicant Tracking System (ATS).
            </p>

            <h2>5. Pricing, Payments &amp; Cancellations</h2>
            <p>
              All prices are listed in Indian Rupees (₹). Paid orders are
              processed online through <strong>Razorpay</strong> (UPI, Cards,
              NetBanking). Work begins only after payment confirmation. Full
              cancellation, refund, Razorpay settlement timelines, and 5-day
              revision rules are set out in our{" "}
              <Link href="/refund-policy">Refund &amp; Cancellation Policy</Link>.
            </p>

            <h2>6. Acceptable Use &amp; Intellectual Property</h2>
            <ul>
              <li>
                Once a paid order is delivered, you receive full personal rights
                to edit and use your delivered resume and add-on templates for
                your job or academic applications.
              </li>
              <li>
                All website code, text, layout, and sample PDFs remain the
                intellectual property of ResumeHelp and may not be resold or
                republished commercially.
              </li>
              <li>
                You agree not to bypass rate limits or daily quotas, probe
                admin/API routes without authorization, or upload malware or
                unlawful content.
              </li>
            </ul>

            <h2>7. Limitation of Liability</h2>
            <p>
              To the maximum extent permitted by applicable Indian law,
              ResumeHelp&apos;s total liability for any claim arising out of a
              paid order is limited to the amount you paid to ResumeHelp for that
              order. We are not liable for third-party service outages (including
              payment gateways, cloud hosting, or AI providers) or indirect job
              application outcomes.
            </p>

            <h2>8. Governing Law &amp; Contact</h2>
            <p>
              These Terms &amp; Conditions are governed by the laws of India,
              with jurisdiction in Patna, Bihar, India, subject to applicable
              consumer-protection laws. For questions, contact{" "}
              <a href="mailto:ResumeHelpOfficial@proton.me">
                ResumeHelpOfficial@proton.me
              </a>
              .
            </p>

            <p className="legal-doc__signoff">ResumeHelp · Patna, Bihar, India</p>

            <p className="field__hint" style={{ marginTop: "1.5rem" }}>
              Related: <Link href="/privacy">Privacy Policy</Link> •{" "}
              <Link href="/refund-policy">Refund &amp; Cancellation Policy</Link>{" "}
              • <Link href="/contact">Contact Us</Link>
            </p>
          </article>
        </div>
      </section>
    </>
  );
}
