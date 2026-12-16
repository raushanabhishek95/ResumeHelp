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

      <section id="hero" className="section">
        <div className="container hero__layout">
          <div className="hero__content">
            <h1>Professional Resume Writing for College Students &amp; Freshers</h1>
            <p className="hero__subtitle">Your first job deserves a better resume.</p>
            <p className="hero__lead">
              Get an ATS-friendly resume highlighting your education, skills and
              projects, even without work experience.
            </p>
            <div className="hero__actions">
              <a href="#plans" className="btn btn--primary">
                View Plans
              </a>
              <Link href="/free-resume-check" className="btn btn--secondary">
                Get Free Resume Check
              </Link>
            </div>
            <p className="hero__note">
              Paid plans from ₹249. Delivered online across India.
            </p>
          </div>

          <div className="hero__visual" aria-hidden="true">
            <div className="resume-compare">
              <div className="resume-draft-slip">
                <span className="resume-draft-slip__tag">Before review</span>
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
                      B.Tech Computer Science, 2026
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
                    <span className="resume-sheet__skill">Git</span>
                  </div>
                </div>

                <div className="resume-sheet__block">
                  <div className="resume-sheet__label-row">
                    <span className="resume-sheet__label">Projects</span>
                    <span className="resume-sheet__tag">Clear impact</span>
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
                  <span>1-page ATS layout</span>
                  <span className="resume-sheet__status">Personally reviewed</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="problem" className="section section--alt">
        <div className="container problem__layout">
          <div className="problem__intro">
            <h2>Your resume may not be showing your full potential.</h2>
            <p className="section__intro">
              You have the degree, you&apos;ve learned new skills and maybe even
              completed a few projects. But does your resume explain all that
              clearly?
            </p>
            <p className="section__closing">
              <strong>
                Your resume should explain your potential, even if you don&apos;t
                have work experience yet.
              </strong>
            </p>
            <div className="section__cta">
              <a href="#plans" className="btn btn--primary">
                See Plans
              </a>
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
                  <h3>Unclear layout.</h3>
                </div>
                <p>
                  Your resume may be hard to scan, so recruiters struggle to
                  find key information.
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
                  <h3>Missing achievements and numbers.</h3>
                </div>
                <p>
                  You may mention what you did, but not what you built, improved
                  or achieved.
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
                  <h3>Weak project descriptions and keywords.</h3>
                </div>
                <p>
                  Your projects may not clearly show your contribution, or the
                  skills and tools for the roles you want.
                </p>
              </div>
            </article>
          </div>
        </div>
      </section>

      <section id="how" className="section">
        <div className="container">
          <div className="section-head">
            <h2>Getting your resume ready is simple.</h2>
            <p className="section__intro">
              Everything happens online, from the comfort of your home.
            </p>
          </div>

          <ol className="process-track">
            <li className="process-step">
              <span className="process-step__num" aria-hidden="true">01</span>
              <h3>Choose your plan.</h3>
              <p>Select Free Check, Student Standard or Student Premium.</p>
            </li>
            <li className="process-step">
              <span className="process-step__num" aria-hidden="true">02</span>
              <h3>Fill out the form.</h3>
              <p>
                Share your education, skills, projects, achievements and career
                goals.
              </p>
            </li>
            <li className="process-step">
              <span className="process-step__num" aria-hidden="true">03</span>
              <h3>Personal call (Premium only).</h3>
              <p>
                A 15-20 minute conversation at a confirmed time via WhatsApp or
                Google Meet.
              </p>
            </li>
            <li className="process-step">
              <span className="process-step__num" aria-hidden="true">04</span>
              <h3>Receive your resume.</h3>
              <p>I&apos;ll send it in PDF and editable Word formats.</p>
            </li>
          </ol>

          <div className="notice how__notice">
            <p>
              Free check: instant AI feedback report (up to 2 checks per day
              with Google Sign-In). Student Standard: within 3 days of receiving
              complete information. Student Premium: within 3 days after your
              personal call. Delivery may take longer during my exam period.
            </p>
          </div>
        </div>
      </section>

      <section id="plans" className="section section--alt">
        <div className="container">
          <div className="section-head">
            <h2>Choose the support you need.</h2>
            <p className="section__intro">Pay only for what you need.</p>
          </div>

          <div className="grid grid--3 plans__grid">
            <article className="pricing-card">
              <h3 className="pricing-card__title">Free Resume Check</h3>
              <p className="pricing-card__price">₹0</p>
              <p className="pricing-card__summary">
                For students who want feedback before buying.
              </p>
              <ul className="pricing-card__features">
                <li>5-point review of your current resume</li>
                <li>Feedback on format and structure</li>
                <li>Project and keyword suggestions</li>
                <li>Suggestions for missing information</li>
                <li>Up to 2 free checks per day (Google Sign-In)</li>
                <li>Delivery: instant AI assessment report</li>
              </ul>
              <FreeCheckPlanCta />
            </article>

            <article className="pricing-card">
              <h3 className="pricing-card__title">Student Standard</h3>
              <p className="pricing-card__price">₹249</p>
              <p className="pricing-card__summary">
                For students who need a professionally prepared resume.
              </p>
              <ul className="pricing-card__features">
                <li>AI-assisted drafting and personal review</li>
                <li>Clean, ATS-friendly formatting</li>
                <li>PDF and editable Word formats</li>
                <li>1 small fix included</li>
                <li>
                  Delivery: within 3 days of receiving complete information
                </li>
              </ul>
              <div className="pricing-card__cta">
                <Link
                  href="/order?plan=standard"
                  className="btn btn--primary btn--full"
                >
                  Get Standard - ₹249
                </Link>
              </div>
            </article>

            <article className="pricing-card pricing-card--highlighted">
              <span className="badge badge--accent">
                Resume preparation + personal guidance
              </span>
              <h3 className="pricing-card__title">Student Premium</h3>
              <p className="pricing-card__price">₹699</p>
              <p className="pricing-card__summary">
                For freshers who want personal guidance.
              </p>
              <ul className="pricing-card__features">
                <li>
                  Everything in Standard, plus a 15-20 minute personal call
                </li>
                <li>
                  Call at a confirmed time slot, via WhatsApp or Google Meet
                </li>
                <li>
                  Resume tailored to your education, skills and career goals
                </li>
                <li>PDF and editable Word formats</li>
                <li>1 revision included</li>
                <li>Delivery: within 3 days after the call</li>
              </ul>
              <div className="pricing-card__cta">
                <Link
                  href="/order?plan=premium"
                  className="btn btn--primary btn--full"
                >
                  Get Premium - ₹699
                </Link>
              </div>
            </article>
          </div>

          <div className="notice notice--primary plans__notice">
            <p>
              Standard includes 1 small fix (minor corrections such as spelling,
              formatting or an existing detail). Premium includes 1 revision
              (reasonable changes after your draft). Request your fix or revision
              within 5 days of delivery.
            </p>
          </div>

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
                  LinkedIn Headline &amp; Summary:{" "}
                  <span className="addon-card__price">₹99.</span>
                </h3>
              </div>
              <p>Make your LinkedIn introduction clear and professional.</p>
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
                  Cover Letter Template:{" "}
                  <span className="addon-card__price">₹99.</span>
                </h3>
              </div>
              <p>
                Get an editable cover letter template to customise for job
                applications.
              </p>
            </article>
          </div>
          <p className="plans__addons-note">
            Add-ons can be selected in the order form.
          </p>

          <div className="group-banner">
            <span className="group-banner__tag" aria-hidden="true">
              10% OFF
            </span>
            <p>
              <strong>10% OFF for 3 or more friends.</strong> Place eligible
              orders together and save 10%. Contact me by email (
              <a href="mailto:ResumeHelpOfficial@proton.me">
                ResumeHelpOfficial@proton.me
              </a>
              ) before submitting your order to arrange the group offer.
            </p>
          </div>

          <p className="plans__payment-note">
            I start work after payment is confirmed.
          </p>
        </div>
      </section>

      <section id="samples" className="section">
        <div className="container">
          <div className="section-head">
            <h2>See what a clearer resume looks like.</h2>
            <p className="section__intro">
              A good resume isn&apos;t about fancy words. It&apos;s about
              presenting your real experience, skills and projects clearly.
            </p>
          </div>

          <p className="samples__label">
            These are fictional samples for illustration, not real customers.
          </p>

          <div className="grid grid--3">
            <article className="card sample-card">
              <div className="sample-card__preview" aria-hidden="true">
                <div className="sample-card__preview-bar">
                  <span>ATS Format</span>
                  <span>PDF</span>
                </div>
                <div className="sample-card__preview-tags">
                  <span>Java</span>
                  <span>React</span>
                  <span>SQL</span>
                  <span>Git</span>
                </div>
              </div>
              <h3>Software Developer (fresher)</h3>
              <p>
                Skills are grouped by type so a recruiter finds them in seconds.
                Each project line says what was built and which tools were used.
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
              <div className="sample-card__preview" aria-hidden="true">
                <div className="sample-card__preview-bar">
                  <span>ATS Format</span>
                  <span>PDF</span>
                </div>
                <div className="sample-card__preview-tags">
                  <span>Excel</span>
                  <span>SQL</span>
                  <span>Reporting</span>
                </div>
              </div>
              <h3>Business Analyst (entry level)</h3>
              <p>
                A BBA fresher with no job experience still shows process,
                reporting and presentation skills through practical projects.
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
              <div className="sample-card__preview" aria-hidden="true">
                <div className="sample-card__preview-bar">
                  <span>ATS Format</span>
                  <span>PDF</span>
                </div>
                <div className="sample-card__preview-tags">
                  <span>Tally</span>
                  <span>Excel</span>
                  <span>GST</span>
                </div>
              </div>
              <h3>Accounts Fresher</h3>
              <p>
                Tally, Excel and basic GST knowledge sit in a clear skills
                block, and the practice bookkeeping project shows hands-on work.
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

      <section id="trust" className="section section--alt">
        <div className="container">
          <h2>Your resume deserves personal attention.</h2>

          <div className="trust-matrix">
            <article className="trust-matrix__cell">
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
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                  <path d="m9 12 2 2 4-4" />
                </svg>
              </span>
              <h3>AI-assisted, personally reviewed</h3>
              <p>
                I use AI tools to help draft your resume, then personally review
                and fact-check it against the details you gave me.
              </p>
            </article>

            <article className="trust-matrix__cell">
              <span className="quiet-icon quiet-icon--accent" aria-hidden="true">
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
                  <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                  <polyline points="22 4 12 14.01 9 11.01" />
                </svg>
              </span>
              <h3>No made-up achievements</h3>
              <p>
                I don&apos;t invent internships, skills, certifications or work
                experience.
              </p>
            </article>

            <article className="trust-matrix__cell">
              <span className="quiet-icon quiet-icon--accent" aria-hidden="true">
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
                  <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                  <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                </svg>
              </span>
              <h3>Privacy comes first</h3>
              <p>
                Your information is used only to prepare and deliver your
                resume. You can request deletion of your data and files.
              </p>
            </article>

            <article className="trust-matrix__cell">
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
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                  <circle cx="12" cy="7" r="4" />
                </svg>
              </span>
              <h3>Your feedback stays yours</h3>
              <p>
                I only show your feedback or resume with your written
                permission.
              </p>
            </article>
          </div>

          <p className="section__closing">
            <strong>
              No false promises. No invented experience. Just a better way to
              present what you already have.
            </strong>
          </p>
        </div>
      </section>

      <section id="about" className="section">
        <div className="container">
          <h2>A little about the person behind ResumeHelp.</h2>

          <div className="about-editorial">
            <div className="about-editorial__identity" aria-hidden="true">
              <span className="about-editorial__seal">R</span>
              <div>
                <strong>ResumeHelp</strong>
                <span>Student-run · Patna, Bihar, India</span>
              </div>
            </div>
            <p className="about-editorial__quote">
              Hi, I&apos;m ResumeHelp. I&apos;m a student myself, and I know how
              confusing a first resume can feel. I started ResumeHelp so
              students and freshers can get affordable, personal resume support.
              I manage every order myself, from your first message to your final
              resume.
            </p>
          </div>
        </div>
      </section>

      <section id="faq" className="section section--alt">
        <div className="container faq__layout">
          <div className="faq__aside">
            <h2>Got questions? I&apos;ve got answers.</h2>
            <p className="section__intro">
              Everything you should know about process, revisions, turnaround,
              and privacy before placing an order.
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
                  form. Premium additionally includes a 15-20 minute personal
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
                  Yes! If three or more friends place eligible orders together,
                  you can receive a 10% group discount. Contact me before
                  submitting your order to coordinate the offer.
                </p>
              </div>
            </details>
          </div>
        </div>
      </section>

      <section id="order" className="section">
        <div className="container">
          <div className="order-panel">
            <div className="order-panel__main">
              <h2>Ready to improve your resume?</h2>
              <p className="section__intro">
                Choose your plan, share your details and I&apos;ll take care of
                the rest.
              </p>

              <div className="order__actions">
                <Link href="/order" className="btn btn--primary">
                  Choose My Resume Plan
                </Link>
                <Link href="/free-resume-check" className="btn btn--secondary">
                  Request Free Resume Check
                </Link>
              </div>

              <ul className="order__notes">
                <li>
                  Both forms ask you to confirm your information is accurate and
                  to agree to the <Link href="/privacy">Privacy Policy</Link>{" "}
                  and <Link href="/terms">Terms &amp; Conditions</Link>.
                </li>
                <li>My services are for users aged 18 or above.</li>
                <li>
                  Contact me by email:{" "}
                  <a href="mailto:ResumeHelpOfficial@proton.me">
                    ResumeHelpOfficial@proton.me
                  </a>
                </li>
              </ul>
            </div>

            <div className="order-panel__steps">
              <h3>How ordering works</h3>
              <ol className="order-steps">
                <li>Fill the order form. It takes about 5 minutes.</li>
                <li>Complete online payment via Razorpay (UPI, Cards, NetBanking).</li>
                <li>I start work after payment is confirmed.</li>
                <li>Premium only: we book your call slot on WhatsApp.</li>
              </ol>
            </div>
          </div>
        </div>
      </section>

      <div className="mobile-sticky-cta" data-sticky-cta>
        <a href="#plans" className="btn btn--primary">
          View Plans
        </a>
      </div>
    </>
  );
}
