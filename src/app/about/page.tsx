import Link from "next/link";
import { JsonLd } from "@/components/JsonLd";
import { buildPageMetadata, getLegalPageJsonLd } from "@/lib/seo";

const ABOUT_TITLE = "About Us — Student-Run Resume Support | ResumeHelp";
const ABOUT_DESCRIPTION =
  "Learn about ResumeHelp, a student-founded online resume service in Patna, Bihar, India helping college students and freshers build honest, ATS-friendly resumes.";

export const metadata = buildPageMetadata({
  title: ABOUT_TITLE,
  description: ABOUT_DESCRIPTION,
  path: "/about",
});

export default function AboutPage() {
  return (
    <>
      <JsonLd
        data={getLegalPageJsonLd(ABOUT_TITLE, "/about", "About Us", {
          description: ABOUT_DESCRIPTION,
        })}
      />

      <section className="section">
        <div className="container">
          <nav className="breadcrumb" aria-label="Breadcrumb">
            <Link href="/">Home</Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page">About Us</span>
          </nav>

          <article className="card legal-doc">
            <h1>About ResumeHelp</h1>
            <p>
              ResumeHelp is an independent, student-run online resume support
              service based in <strong>Patna, Bihar, India</strong>, built for
              Indian college students and freshers aged 18 and above.
            </p>

            <h2>Why ResumeHelp Exists</h2>
            <p>
              Writing your first resume without prior full-time experience can
              feel confusing. ResumeHelp was started so students can get clear,
              honest, and affordable resume feedback and preparation without
              exaggerated promises or inflated agency pricing.
            </p>

            <h2>How We Work</h2>
            <ul>
              <li>
                <strong>Free AI Readiness Check (₹0):</strong> Upload your PDF
                or DOCX resume after Google Sign-In to get an instant
                5-category educational readiness report (up to 2 free checks per
                day).
              </li>
              <li>
                <strong>Paid Plans with Personal Review:</strong> Student
                Standard (₹249) and Student Premium (₹699) combine AI-assisted
                drafting with personal human review and fact-checking before
                delivering your PDF and editable Word files.
              </li>
              <li>
                <strong>No Invented Experience:</strong> We never fabricate
                internships, job titles, skills, certifications, or fake metrics.
              </li>
              <li>
                <strong>Transparent Policies:</strong> Uploaded resume files are
                deleted 30 days after delivery or earlier on request, and paid
                orders are protected by clear pre-start refund and 5-day
                revision rules.
              </li>
            </ul>

            <h2>Quick Links</h2>
            <p>
              Explore our <Link href="/#plans">plans &amp; pricing</Link>, view{" "}
              <Link href="/#samples">fictional ATS resume samples</Link>, run a{" "}
              <Link href="/free-resume-check">Free Resume Check</Link>, or{" "}
              <Link href="/order">place a resume order</Link>. Need assistance?{" "}
              <Link href="/contact">Contact us</Link> at{" "}
              <a href="mailto:ResumeHelpOfficial@proton.me">
                ResumeHelpOfficial@proton.me
              </a>
              .
            </p>

            <p className="legal-doc__signoff">ResumeHelp · Patna, Bihar, India</p>
          </article>
        </div>
      </section>
    </>
  );
}
