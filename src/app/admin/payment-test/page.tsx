import type { Metadata } from "next";
import { AdminLoginForm } from "@/components/AdminLoginForm";
import { AdminPaymentTestClient } from "@/components/AdminPaymentTestClient";
import { getAdminSession } from "@/lib/admin-auth";
import { getRazorpayDiagnostics } from "@/lib/razorpay";

export const metadata: Metadata = {
  title: "Live Payment Verification | ResumeHelp",
  robots: {
    index: false,
    follow: false,
  },
};

export const dynamic = "force-dynamic";

export default async function AdminPaymentTestPage() {
  const session = await getAdminSession();
  let keyMode: "live" | "test" | "missing" = "missing";
  if (session.authorized && session.email) {
    const diag = getRazorpayDiagnostics();
    keyMode = diag.startsWithRzpLive
      ? "live"
      : diag.startsWithRzpTest
      ? "test"
      : "missing";
  }

  return (
    <section className="section admin-page-section">
      <div className="container">
        {session.authorized && session.email ? (
          <AdminPaymentTestClient
            adminEmail={session.email}
            keyMode={keyMode}
          />
        ) : (
          <AdminLoginForm
            unauthorizedEmail={
              session.reason === "forbidden" ? session.email : null
            }
            misconfigured={session.reason === "misconfigured"}
          />
        )}
      </div>
    </section>
  );
}
