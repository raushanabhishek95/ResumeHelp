import Link from "next/link";
import { FreeCheckPlanCta } from "@/components/FreeCheckPlanCta";
import { HomeEffects } from "@/components/HomeEffects";
import { JsonLd } from "@/components/JsonLd";
import { buildPageMetadata, getHomeJsonLd } from "@/lib/seo";

export const metadata = buildPageMetadata({
  title: "ResumeHelp | Resume Writing for Freshers in India",
  description:
    "Get an ATS-friendly resume for your first job or internship. Free resume ATS score checker and fresher resume writing in India, paid plans from ₹249.",
  path: "/",
});

export default function HomePage() {
  return (
    <>
      <JsonLd data={getHomeJsonLd()} />
      <HomeEffects />

      {/* 1. Asymmetric Hero with Realistic Resume Workbench Preview */}
      <section id="hero" className="section">
        <div className="container hero__layout">
          <div className="hero__content">
            <p className="hero__eyebrow">
              ATS-friendly resumes · Built for Indian college students and freshers
            </p>
            <h1>Resumes that explain your real potential</h1>
            <p className="hero__lead">
              Turn academic projects, coursework, and technical skills into a
              clear 1-page ATS resume — even without prior full-time work
              experience.
            </p>
            <div className="hero__actions">
              <Link href="/order" className="btn btn--primary">
                Get My Resume
              </Link>
              <Link href="/free-resume-check" className="btn btn--secondary">
                Check My Resume Free
              </Link>
            </div>
            <p className="hero__note">
              Free AI readiness check (₹0) · Full preparation from ₹249 ·
              Delivered in PDF and editable Word across India
            </p>
          </div>

          <div className="hero__visual" aria-hidden="true">
            <div className="resume-compare">
              <div className="resume-draft-slip">
                <div className="resume-draft-slip__head">
                  <span className="resume-draft-slip__tag">Before review</span>
                  <span className="resume-draft-slip__issue">Unstructured draft</span>
                </div>
                <p>
                  &ldquo;Did college project using Python. Know C, HTML, SQL and
                  teamwork.&rdquo;
                </p>
              </div>

              <div className="resume-sheet">
                <div className="resume-sheet__header">
                  <div>
                    <div className="resume-sheet__name">Aarav Kulkarni</div>
                    <div className="resume-sheet__degree">
                      B.Tech Computer Science, 2026 · CGPA 8.4/10
                    </div>
                  </div>
                  <span className="resume-sheet__meta">Bengaluru · GitHub</span>
                </div>

                <div className="resume-sheet__block">
                  <div className="resume-sheet__label-row">
                    <span className="resume-sheet__label">Technical Skills</span>
                    <span className="resume-sheet__tag">Grouped by type</span>
                  </div>
                  <div className="resume-sheet__skills">
                    <span className="resume-sheet__skill">Python</span>
                    <span className="resume-sheet__skill">TypeScript</span>
                    <span className="resume-sheet__skill">SQL</span>
                    <span className="resume-sheet__skill">React</span>
                    <span className="resume-sheet__skill">Node.js</span>
                    <span className="resume-sheet__skill">Git</span>
                  </div>
                </div>

                <div className="resume-sheet__block">
                  <div className="resume-sheet__label-row">
                    <span className="resume-sheet__label">Academic Projects</span>
                    <span className="resume-sheet__tag">Concrete scope</span>
                  </div>
                  <div className="resume-sheet__project-title">
                    Campus Attendance Tracker (Node.js, PostgreSQL)
                  </div>
                  <ul className="resume-sheet__bullets">
                    <li>
                      Built REST endpoints and automated CSV exports used across
                      4 department labs.
                    </li>
                    <li>
                      Added validation checks to prevent duplicate attendance
                      entries.
                    </li>
                  </ul>
                </div>

                <div className="resume-sheet__footer">
                  <div className="resume-sheet__checks">
                    <span>1-page ATS layout</span>
                    <span>PDF + Word</span>
                  </div>
                  <span className="resume-sheet__status">Personally reviewed</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Honest Commitment Strip (No Fabricated Metrics) */}
      <section className="trust-strip" aria-label="Core service commitments">
        <div className="container">
          <div className="trust-strip__grid">
            <div className="trust-strip__item">
              <span className="trust-strip__index" aria-hidden="true">01</span>
              <div>
                <p className="trust-strip__title">AI-assisted, personally reviewed</p>
                <p className="trust-strip__desc">
                  Every paid draft is checked line by line against the details you provide.
                </p>
              </div>
            </div>
            <div className="trust-strip__item">
              <span className="trust-strip__index" aria-hidden="true">02</span>
              <div>
                <p className="trust-strip__title">Zero invented experience</p>
                <p className="trust-strip__desc">
                  We never fabricate internships, job titles, skills, or fake numbers.
                </p>
              </div>
            </div>
            <div className="trust-strip__item">
              <span className="trust-strip__index" aria-hidden="true">03</span>
              <div>
                <p className="trust-strip__title">PDF and editable Word</p>
                <p className="trust-strip__desc">
                  Delivered ready to send, plus an editable Word file for future updates.
                </p>
              </div>
            </div>
            <div className="trust-strip__item">
              <span className="trust-strip__index" aria-hidden="true">04</span>
              <div>
                <p className="trust-strip__title">30-day file deletion</p>
                <p className="trust-strip__desc">
                  Uploaded resumes are removed from private storage 30 days after delivery.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Features & Problem Diagnostic Ledger */}
      <section id="features" className="section section--alt">
        <div className="container problem__layout">
          <div>
            <p className="section-eyebrow">Why resumes get skipped</p>
            <h2>Your resume may not be showing your full potential</h2>
            <p className="section__intro">
              You have the degree, you have learned relevant tools, and you have
              built academic projects. When formatting is cluttered or bullets
              are vague, recruiters miss what you actually know.
            </p>

            <ul className="feature-checklist">
              <li>Single-column ATS-readable formatting with standard headings</li>
              <li>Fresher-focused framing around projects, coursework, and skills</li>
              <li>AI-assisted structuring paired with personal human fact-checking</li>
              <li>Delivered in both PDF and editable Word (.docx) formats</li>
              <li>5-day post-delivery fix (Standard) or revision (Premium) window</li>
            </ul>

            <div className="section__cta">
              <a href="#plans" className="btn btn--primary">
                Compare Plans
              </a>
              <Link href="/free-resume-check" className="btn btn--secondary">
                Run Free Check
              </Link>
            </div>
          </div>

          <div className="problem-ledger">
            <article className="problem-ledger__item">
              <span className="ledger-index" aria-hidden="true">01</span>
              <div className="problem-ledger__body">
                <div className="problem-ledger__head">
                  <span className="quiet-icon" aria-hidden="true">
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <rect x="3" y="3" width="18" height="18" rx="2" />
                      <line x1="3" y1="9" x2="21" y2="9" />
                      <line x1="9" y1="21" x2="9" y2="9" />
                    </svg>
                  </span>
                  <h3>Unclear layout and ATS parsing hazards</h3>
                </div>
                <p>
                  Multi-column templates, decorative bars, and inconsistent spacing
                  make resumes harder for both recruiters and ATS software to scan.
                </p>
              </div>
            </article>

            <article className="problem-ledger__item">
              <span className="ledger-index" aria-hidden="true">02</span>
              <div className="problem-ledger__body">
                <div className="problem-ledger__head">
                  <span className="quiet-icon" aria-hidden="true">
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
                    </svg>
                  </span>
                  <h3>Missing scope and measurable context</h3>
                </div>
                <p>
                  Listing only what a project was called hides what you personally
                  built, improved, tested, or delivered.
                </p>
              </div>
            </article>

            <article className="problem-ledger__item">
              <span className="ledger-index" aria-hidden="true">03</span>
              <div className="problem-ledger__body">
                <div className="problem-ledger__head">
                  <span className="quiet-icon" aria-hidden="true">
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <polygon points="12 2 2 7 12 12 22 7 12 2" />
                      <polyline points="2 17 12 22 22 17" />
                      <polyline points="2 12 12 17 22 12" />
                    </svg>
                  </span>
                  <h3>Unorganized skills and weak role keywords</h3>
                </div>
                <p>
                  Mixing programming languages, tools, and soft skills in one
                  block hides the specific capabilities hiring teams search for.
                </p>
              </div>
            </article>

            <div className="problem-ledger__footer">
              <p>
                <strong>Honest positioning for freshers:</strong> Your resume
                should explain what you can do clearly, even before your first
                full-time job.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 4. 5-Step Journey */}
      <section id="how" className="section">
        <div className="container">
          <div className="section-head">
            <p className="section-eyebrow">How it works</p>
            <h2>From draft upload to final PDF and Word</h2>
            <p className="section__intro">
              Everything happens online from home — transparent steps from your
              first upload to final delivery.
            </p>
          </div>

          <ol className="process-track process-track--5">
            <li className="process-step">
              <span className="process-step__num" aria-hidden="true">01</span>
              <h3>Choose a plan</h3>
              <p>Pick Free Check (₹0), Student Standard (₹249), or Student Premium (₹699).</p>
            </li>
            <li className="process-step">
              <span className="process-step__num" aria-hidden="true">02</span>
              <h3>Submit details &amp; resume</h3>
              <p>Upload your resume and share your education, skills, projects, and target role.</p>
            </li>
            <li className="process-step">
              <span className="process-step__num" aria-hidden="true">03</span>
              <h3>Complete payment</h3>
              <p>Paid plans use Razorpay (UPI, Cards, or NetBanking). Work starts once confirmed.</p>
            </li>
            <li className="process-step">
              <span className="process-step__num" aria-hidden="true">04</span>
              <h3>Preparation &amp; review</h3>
              <p>Drafted and personally fact-checked (plus a 15–20 min call on Student Premium).</p>
            </li>
            <li className="process-step">
              <span className="process-step__num" aria-hidden="true">05</span>
              <h3>Receive your final resume</h3>
              <p>Get your finished ATS-friendly resume in PDF and editable Word formats.</p>
            </li>
          </ol>

          <div className="notice how__notice">
            <p>
              <strong>Turnaround times:</strong> Free check delivers an instant
              AI readiness report (up to 2 checks per day via Google Sign-In).
              Student Standard delivers within 3 days of complete details and
              payment. Student Premium delivers within 3 days after your
              personal WhatsApp or Google Meet call. Delivery may take slightly
              longer during founder exam periods.
            </p>
          </div>
        </div>
      </section>

      {/* 5. Pricing Section */}
      <section id="plans" className="section section--alt">
        <div className="container">
          <div className="section-head">
            <p className="section-eyebrow">Transparent pricing</p>
            <h2>Choose the support you need</h2>
            <p className="section__intro">
              Start with a free AI readiness score, or order personally reviewed
              resume preparation with zero hidden fees.
            </p>
          </div>

          <div className="grid grid--3 plans__grid">
            <article className="pricing-card">
              <div className="pricing-card__top">
                <h3 className="pricing-card__title">Free Resume Check</h3>
                <p className="pricing-card__price">₹0</p>
                <p className="pricing-card__summary">
                  For students who want structured feedback before buying.
                </p>
              </div>
              <ul className="pricing-card__features">
                <li>5-category ATS readiness score (0–100)</li>
                <li>Formatting and structure feedback</li>
                <li>Project bullet and keyword suggestions</li>
                <li>Missing sections checklist</li>
                <li>Up to 2 free checks per day (Google Sign-In)</li>
                <li>Instant AI assessment report</li>
              </ul>
              <FreeCheckPlanCta />
            </article>

            <article className="pricing-card">
              <div className="pricing-card__top">
                <h3 className="pricing-card__title">Student Standard</h3>
                <p className="pricing-card__price">₹249</p>
                <p className="pricing-card__summary">
                  For students who need a clean, personally reviewed resume.
                </p>
              </div>
              <ul className="pricing-card__features">
                <li>AI-assisted drafting and personal review</li>
                <li>Clean, ATS-friendly formatting</li>
                <li>PDF and editable Word formats</li>
                <li>1 small fix included (within 5 days)</li>
                <li>Delivery within 3 days of complete details</li>
              </ul>
              <div className="pricing-card__cta">
                <Link
                  href="/order?plan=standard"
                  className="btn btn--secondary btn--full"
                >
                  Get Standard — ₹249
                </Link>
              </div>
            </article>

            <article className="pricing-card pricing-card--highlighted">
              <div className="pricing-card__top">
                <div className="pricing-card__label-row">
                  <h3 className="pricing-card__title">Student Premium</h3>
                  <span className="badge badge--accent">Personal guidance</span>
                </div>
                <p className="pricing-card__price">₹699</p>
                <p className="pricing-card__summary">
                  For freshers who want 1-on-1 guidance before drafting.
                </p>
              </div>
              <ul className="pricing-card__features">
                <li>Everything in Standard, plus a 15–20 minute personal call</li>
                <li>Call via WhatsApp or Google Meet at a confirmed slot</li>
                <li>Resume tailored to your education, skills, and career goals</li>
                <li>PDF and editable Word formats</li>
                <li>1 revision included (within 5 days)</li>
                <li>Delivery within 3 days after the call</li>
              </ul>
              <div className="pricing-card__cta">
                <Link
                  href="/order?plan=premium"
                  className="btn btn--primary btn--full"
                >
                  Get Premium — ₹699
                </Link>
              </div>
            </article>
          </div>

          <div className="notice notice--primary plans__notice">
            <p>
              Standard includes 1 small fix (minor corrections such as spelling,
              formatting, or an existing detail). Premium includes 1 revision
              (reasonable changes after your draft). Request your fix or revision
              within 5 days of delivery.
            </p>
          </div>

          <div className="plans__extras">
            <div className="grid grid--2 plans__addons">
              <article className="addon-tile">
                <div className="addon-tile__head">
                  <span className="quiet-icon" aria-hidden="true">
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-4 0v7h-4v-7a6 6 0 0 1 6-6z" />
                      <rect x="2" y="9" width="4" height="12" />
                      <circle cx="4" cy="4" r="2" />
                    </svg>
                  </span>
                  <h3>
                    LinkedIn Headline &amp; Summary{" "}
                    <span className="addon-card__price">₹99</span>
                  </h3>
                </div>
                <p>
                  Optional add-on to make your LinkedIn introduction clear and
                  aligned with your target role.
                </p>
              </article>

              <article className="addon-tile">
                <div className="addon-tile__head">
                  <span className="quiet-icon" aria-hidden="true">
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
                      <polyline points="22,6 12,13 2,6" />
                    </svg>
                  </span>
                  <h3>
                    Cover Letter Template{" "}
                    <span className="addon-card__price">₹99</span>
                  </h3>
                </div>
                <p>
                  Optional editable cover letter template you can customise for
                  internship and fresher applications.
                </p>
              </article>
            </div>

            <div className="group-banner">
              <span className="group-banner__tag">10% Group Offer</span>
              <p>
                <strong>10% off for 3 or more friends.</strong> Place eligible
                orders together and save 10%. Email{" "}
                <a href="mailto:ResumeHelpOfficial@proton.me">
                  ResumeHelpOfficial@proton.me
                </a>{" "}
                before submitting your order to coordinate the discount.
              </p>
            </div>

            <p className="plans__payment-note">
              Add-ons can be selected inside the order form. Preparation begins
              after payment confirmation.
            </p>
          </div>
        </div>
      </section>

      {/* 6. Portfolio-Style Resume Samples */}
      <section id="samples" className="section">
        <div className="container">
          <div className="section-head">
            <p className="section-eyebrow">Sample gallery</p>
            <h2>See what a clearer fresher resume looks like</h2>
            <p className="section__intro">
              Good resumes do not rely on decorative templates. They organise
              your real education, tools, and projects so recruiters scan them
              in seconds.
            </p>
          </div>

          <p className="samples__label">
            Illustrative fictional samples only — not real customers.
          </p>

          <div className="grid grid--3">
            <article className="card sample-card">
              <div className="sample-sheet-mini" aria-hidden="true">
                <div className="sample-sheet-mini__head">
                  <div>
                    <strong>Rohan Verma</strong>
                    <span>B.Tech CSE · Fresher</span>
                  </div>
                  <span className="sample-sheet-mini__fmt">ATS PDF</span>
                </div>
                <div className="sample-sheet-mini__skills">
                  <span>Java</span>
                  <span>React</span>
                  <span>SQL</span>
                  <span>Git</span>
                </div>
                <p className="sample-sheet-mini__line">
                  Built a student issue tracker with role-based login and SQL
                  filtering across 3 campus clubs.
                </p>
              </div>
              <h3>Software Developer (Fresher)</h3>
              <p>
                Skills are grouped by category so engineering recruiters spot
                languages, frameworks, and databases immediately.
              </p>
              <div className="sample-card__cta">
                <a
                  href="/assets/samples/01_Software_Developer_ATS.pdf"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn--secondary btn--full"
                >
                  View sample PDF
                </a>
              </div>
            </article>

            <article className="card sample-card">
              <div className="sample-sheet-mini" aria-hidden="true">
                <div className="sample-sheet-mini__head">
                  <div>
                    <strong>Ananya Nair</strong>
                    <span>BBA · Entry Level</span>
                  </div>
                  <span className="sample-sheet-mini__fmt">ATS PDF</span>
                </div>
                <div className="sample-sheet-mini__skills">
                  <span>Excel</span>
                  <span>SQL</span>
                  <span>Power BI</span>
                  <span>Reporting</span>
                </div>
                <p className="sample-sheet-mini__line">
                  Cleaned 12,000-row retail dataset in Excel and SQL to build a
                  weekly inventory summary dashboard.
                </p>
              </div>
              <h3>Business Analyst (Entry Level)</h3>
              <p>
                Shows how a BBA graduate without full-time work history can
                highlight analytical process and reporting projects.
              </p>
              <div className="sample-card__cta">
                <a
                  href="/assets/samples/03_Business_Analyst_ATS.pdf"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn--secondary btn--full"
                >
                  View sample PDF
                </a>
              </div>
            </article>

            <article className="card sample-card">
              <div className="sample-sheet-mini" aria-hidden="true">
                <div className="sample-sheet-mini__head">
                  <div>
                    <strong>Kunal Singh</strong>
                    <span>B.Com · Accounts Fresher</span>
                  </div>
                  <span className="sample-sheet-mini__fmt">ATS PDF</span>
                </div>
                <div className="sample-sheet-mini__skills">
                  <span>Tally</span>
                  <span>Excel</span>
                  <span>GST</span>
                  <span>Bookkeeping</span>
                </div>
                <p className="sample-sheet-mini__line">
                  Prepared sample GST reconciliation sheets and ledger entries
                  using TallyPrime and Excel formulas.
                </p>
              </div>
              <h3>Accounts Fresher</h3>
              <p>
                Places Tally, Excel, and GST skills prominently while framing
                academic bookkeeping practice as hands-on readiness.
              </p>
              <div className="sample-card__cta">
                <a
                  href="/assets/samples/04_Accounts_Fresher_ATS.pdf"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn--secondary btn--full"
                >
                  View sample PDF
                </a>
              </div>
            </article>
          </div>
        </div>
      </section>

      {/* 7. Founder Note / Trust */}
      <section id="about" className="section section--alt">
        <div className="container">
          <p className="section-eyebrow">About the service</p>
          <h2>Built by a student, for students across India</h2>

          <div className="about-editorial">
            <div className="about-editorial__identity">
              <span className="about-editorial__seal" aria-hidden="true">R</span>
              <div>
                <strong>ResumeHelp</strong>
                <span>Student-run · Patna, Bihar, India</span>
              </div>
            </div>
            <div className="about-editorial__body">
              <p className="about-editorial__quote">
                Hi, I&apos;m ResumeHelp. I&apos;m a student myself, and I know how
                confusing writing your first resume can feel. I started
                ResumeHelp so college students and freshers can get affordable,
                personal resume support without inflated agency fees or fake
                promises. I review and manage every order myself, from your
                first message to your final files.
              </p>
              <div className="about-editorial__links">
                <Link href="/about">Read more about ResumeHelp</Link>
                <span aria-hidden="true">·</span>
                <Link href="/contact">Contact support</Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 8. FAQ Accordion */}
      <section id="faq" className="section">
        <div className="container faq__layout">
          <div className="faq__aside">
            <p className="section-eyebrow">Common questions</p>
            <h2>Answers before you order</h2>
            <p className="section__intro">
              Clear policies on ATS compatibility, delivery turnaround, small
              fixes, revisions, Razorpay payments, and data privacy.
            </p>
          </div>

          <div className="accordion faq__accordion">
            <details>
              <summary>What is an ATS-friendly resume?</summary>
              <div className="accordion__body">
                <p>
                  ATS stands for Applicant Tracking System. It is software some
                  employers use to organise and screen job applications. An
                  ATS-friendly resume uses clear formatting, standard headings
                  and relevant keywords to make your information easier for
                  these systems to process. No format can guarantee that an ATS
                  will accept or rank your resume.
                </p>
              </div>
            </details>

            <details>
              <summary>Can you guarantee me a job or interview?</summary>
              <div className="accordion__body">
                <p>
                  No. Nobody can honestly guarantee a job or interview through
                  resume writing alone. I focus on making your resume clearer,
                  more professional and recruiter-friendly so your qualifications
                  are easier to understand.
                </p>
              </div>
            </details>

            <details>
              <summary>How long does it take to receive my resume?</summary>
              <div className="accordion__body">
                <p>
                  Free check: instant AI readiness report after signing in with
                  Google. Student Standard: within 3 days of receiving your
                  complete information. Student Premium: within 3 days after
                  your personal call. I&apos;ll inform you if anything is missing
                  or a delay occurs. Delivery may take longer during my exam
                  period.
                </p>
              </div>
            </details>

            <details>
              <summary>What is included in a small fix?</summary>
              <div className="accordion__body">
                <p>
                  A small fix means one minor correction, such as a spelling
                  mistake, formatting adjustment or correction to an existing
                  detail. It does not include a complete rewrite or major changes
                  to your resume. You must request your small fix or revision
                  within 5 days of delivery.
                </p>
              </div>
            </details>

            <details>
              <summary>How can I make the payment?</summary>
              <div className="accordion__body">
                <p>
                  You pay online directly after submitting the order form via
                  Razorpay (UPI, Cards, or NetBanking). I start work after
                  payment is confirmed.
                </p>
              </div>
            </details>

            <details>
              <summary>Is my personal information safe?</summary>
              <div className="accordion__body">
                <p>
                  I use your information only to prepare and deliver your
                  requested service. Some details and files may be processed
                  using AI writing tools and cloud services strictly for resume
                  preparation and delivery. I don&apos;t sell your personal
                  information. Resume files and uploads, including free-check
                  uploads, are deleted 30 days after delivery or earlier on
                  request. Basic order and payment records may be kept for tax
                  and accounting.
                </p>
              </div>
            </details>

            <details>
              <summary>What if I&apos;m not happy with my resume?</summary>
              <div className="accordion__body">
                <p>
                  If something is missing or doesn&apos;t match the information
                  you provided, contact me within 5 days of delivery. I&apos;ll
                  correct genuine errors on my side for free within this period.
                </p>
              </div>
            </details>

            <details>
              <summary>
                Do I need work experience to get a professional resume?
              </summary>
              <div className="accordion__body">
                <p>
                  Not at all. I work with college students and freshers too.
                  Your academic projects, internships, certifications, technical
                  skills and extracurricular achievements can all be relevant when
                  presented properly.
                </p>
              </div>
            </details>

            <details>
              <summary>
                What is the difference between Standard and Premium?
              </summary>
              <div className="accordion__body">
                <p>
                  Standard includes resume preparation using your submitted
                  form. Premium additionally includes a 15–20 minute personal
                  call to understand your background and career goals before I
                  prepare your resume. If you miss a call, I&apos;ll reschedule
                  once. A second missed call may delay delivery.
                </p>
              </div>
            </details>

            <details>
              <summary>Can I order a resume for my friends too?</summary>
              <div className="accordion__body">
                <p>
                  Yes. If three or more friends place eligible orders together,
                  you can receive a 10% group discount. Contact me before
                  submitting your order to coordinate the offer.
                </p>
              </div>
            </details>
          </div>
        </div>
      </section>

      {/* 9. Final Conversion Panel */}
      <section id="order" className="section section--alt">
        <div className="container">
          <div className="order-panel">
            <div className="order-panel__main">
              <p className="section-eyebrow">Get started</p>
              <h2>Ready to improve your resume</h2>
              <p className="section__intro">
                Choose a plan, submit your details, or check your existing resume
                for free before placing an order.
              </p>

              <div className="order__actions">
                <Link href="/order" className="btn btn--primary">
                  Get My Resume
                </Link>
                <Link href="/free-resume-check" className="btn btn--secondary">
                  Check My Resume Free
                </Link>
              </div>

              <ul className="order__notes">
                <li>
                  Both forms ask you to confirm your information is accurate and
                  agree to the <Link href="/privacy">Privacy Policy</Link> and{" "}
                  <Link href="/terms">Terms &amp; Conditions</Link>.
                </li>
                <li>Services are available for individuals aged 18 years and above.</li>
                <li>
                  Support email:{" "}
                  <a href="mailto:ResumeHelpOfficial@proton.me">
                    ResumeHelpOfficial@proton.me
                  </a>
                </li>
              </ul>
            </div>

            <div className="order-panel__steps">
              <h3>Order summary checklist</h3>
              <ol className="order-steps">
                <li>Fill out the order form (about 5 minutes).</li>
                <li>Complete payment securely via Razorpay (UPI, Cards, NetBanking).</li>
                <li>Preparation starts once payment is confirmed.</li>
                <li>Premium only: confirm your 15–20 minute call slot on WhatsApp.</li>
              </ol>
            </div>
          </div>
        </div>
      </section>

      <div className="mobile-sticky-cta" data-sticky-cta>
        <Link href="/order" className="btn btn--primary">
          Get My Resume
        </Link>
      </div>
    </>
  );
}
