import Link from "next/link";

export default function NotFoundPage() {
  return (
    <section className="section">
      <div className="container form-shell">
        <div className="card">
          <p className="field__hint">Error 404</p>
          <h1>Page not found</h1>
          <p className="section__intro">
            The page you requested does not exist or may have moved. Use one of
            the links below to continue.
          </p>
          <div className="hero__actions">
            <Link href="/" className="btn btn--primary">
              Back to Home
            </Link>
            <Link href="/free-resume-check" className="btn btn--secondary">
              Free Resume Check
            </Link>
            <Link href="/order" className="btn btn--secondary">
              Order Resume
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
