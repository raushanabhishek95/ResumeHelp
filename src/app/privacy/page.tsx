import Link from "next/link";
import { JsonLd } from "@/components/JsonLd";
import { buildPageMetadata, getLegalPageJsonLd } from "@/lib/seo";

const PRIVACY_TITLE = "Privacy Notice — Data Protection & Deletion | ResumeHelp";

export const metadata = buildPageMetadata({
  title: PRIVACY_TITLE,
  description:
    "Read how ResumeHelp collects, processes with AI and cloud tools, protects, and deletes uploaded resumes and student data within 30 days.",
  path: "/privacy",
});

export default function PrivacyPage() {
  return (
    <>
      <JsonLd
        data={getLegalPageJsonLd(PRIVACY_TITLE, "/privacy", "Privacy Notice")}
      />

      <section className="section">
        <div className="container">
          <nav className="breadcrumb" aria-label="Breadcrumb">
            <Link href="/">Home</Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page">Privacy Notice</span>
          </nav>

          <article className="card legal-doc">
            <h1>Privacy Notice</h1>
            <p>At ResumeHelp, your privacy matters.</p>
            <p>
              When you use my services, I may collect information such as your
              name, email address, WhatsApp number, education details, skills,
              work experience and uploaded resume.
            </p>

            <h2>How I use your information</h2>
            <p>
              I use your information only to: review your existing resume;
              prepare and improve your resume; communicate with you about your
              order; deliver the services you have requested.
            </p>

            <h2>AI tools and cloud services</h2>
            <p>
              I may use AI writing tools and cloud-based services to help
              prepare, edit, store and deliver your resume. Your information and
              files are processed through these services only for the purpose of
              providing the requested service.
            </p>

            <h2>Data sharing</h2>
            <p>
              I do not sell your personal information. Information may be
              processed by service providers when reasonably necessary to
              prepare and deliver your resume.
            </p>

            <h2>Data storage and deletion</h2>
            <p>
              Resume files and uploads, including those from the free check, are
              deleted 30 days after delivery or earlier on request. Basic order
              and payment records may be kept for tax and accounting purposes, in
              accordance with applicable legal requirements. You can request
              deletion of eligible personal information by contacting me at{" "}
              <a href="mailto:ResumeHelpOfficial@proton.me">
                ResumeHelpOfficial@proton.me
              </a>
              .
            </p>

            <h2>Age requirement</h2>
            <p>My services are for users aged 18 or above.</p>

            <h2>Contact</h2>
            <p>
              For privacy-related questions or deletion requests:{" "}
              <a href="mailto:ResumeHelpOfficial@proton.me">
                ResumeHelpOfficial@proton.me
              </a>
            </p>
            <p className="legal-doc__signoff">ResumeHelp</p>

            <p className="field__hint" style={{ marginTop: "1.5rem" }}>
              Related:{" "}
              <Link href="/refund-policy">Refund &amp; Revision Policy</Link> •{" "}
              <Link href="/free-resume-check">Free Resume Check</Link> •{" "}
              <Link href="/order">Order Resume</Link>
            </p>
          </article>
        </div>
      </section>
    </>
  );
}
