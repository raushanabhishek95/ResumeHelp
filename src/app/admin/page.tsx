import type { Metadata } from "next";
import { AdminDashboard } from "@/components/AdminDashboard";
import { AdminLoginForm } from "@/components/AdminLoginForm";
import "@/components/admin/admin.css";
import { getAdminSession } from "@/lib/admin-auth";

export const metadata: Metadata = {
  title: "Admin Workspace | ResumeHelp",
  robots: {
    index: false,
    follow: false,
  },
};

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const session = await getAdminSession();

  if (session.authorized && session.email) {
    return <AdminDashboard adminEmail={session.email} />;
  }

  return (
    <section className="section admin-page-section">
      <div className="container">
        <AdminLoginForm
          unauthorizedEmail={
            session.reason === "forbidden" ? session.email : null
          }
          misconfigured={session.reason === "misconfigured"}
        />
      </div>
    </section>
  );
}
