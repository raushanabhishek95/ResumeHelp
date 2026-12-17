import Link from "next/link";
import { JsonLd } from "@/components/JsonLd";
import { OrderForm } from "@/components/OrderForm";
import { normalizePlanId } from "@/lib/pricing";
import { isReferralFeatureEnabled } from "@/lib/referral-server";
import { buildPageMetadata, getOrderJsonLd } from "@/lib/seo";
import { REFERRAL_CODE_REGEX } from "@/lib/validation";

export const metadata = buildPageMetadata({
  title: "Order ATS-Friendly Fresher Resume (From ₹249) | ResumeHelp",
  description:
    "Order a personally reviewed, ATS-friendly student or fresher resume. Choose Student Standard (₹249) or Student Premium (₹699) with PDF and Word delivery.",
  path: "/order",
});

export default async function OrderPage({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string; ref?: string }>;
}) {
  const params = await searchParams;
  const initialPlan = normalizePlanId(params.plan) ?? "standard";
  const referralEnabled = isReferralFeatureEnabled();
  const rawRef = typeof params.ref === "string" ? params.ref.trim().toUpperCase() : "";
  const initialReferralCode =
    referralEnabled && REFERRAL_CODE_REGEX.test(rawRef) ? rawRef : "";

  return (
    <>
      <JsonLd data={getOrderJsonLd()} />

      <section className="section">
        <div className="container form-shell form-shell--order">
          <nav className="breadcrumb no-print" aria-label="Breadcrumb">
            <Link href="/">Home</Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page">Order Resume</span>
          </nav>

          <div className="form-header no-print">
            <h1>ResumeHelp Order</h1>
            <p>
              Select Student Standard (₹249) or Student Premium (₹699), share
              your education and project details, and receive an ATS-friendly
              resume in PDF and editable Word formats. Looking for instant
              feedback first? Try the{" "}
              <Link href="/free-resume-check">Free Resume Check</Link>.
            </p>
            <div className="notice notice--primary" style={{ marginTop: "1rem" }}>
              <p>
                Our services are available for individuals aged 18 years and
                above. Orders are governed by our{" "}
                <Link href="/terms">Terms &amp; Conditions</Link> and{" "}
                <Link href="/refund-policy">
                  Refund &amp; Cancellation Policy
                </Link>
                .
              </p>
            </div>
          </div>

          <OrderForm
            initialPlan={initialPlan}
            initialReferralCode={initialReferralCode}
            referralEnabled={referralEnabled}
          />
        </div>
      </section>
    </>
  );
}
