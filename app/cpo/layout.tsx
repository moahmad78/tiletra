import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCpoSession } from "@/lib/cpo/auth";
import CpoTop from "@/components/cpo/CpoTop";
import AdminCpoTopBar from "@/components/admin/AdminCpoTopBar";
import "../vendor/vendor.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "CPO panel",
  robots: { index: false, follow: false },
};

export default async function CpoLayout({ children }: { children: React.ReactNode }) {
  const session = await getCpoSession();
  if (!session) redirect("/vendor/login");

  return (
    <>
      {session.isAdminAccess && <AdminCpoTopBar adminEmail={session.email} />}
      <div className="vp">
        <CpoTop isAdmin={Boolean(session.isAdminAccess)} />
        <main className="vp-main">{children}</main>
      </div>
    </>
  );
}
