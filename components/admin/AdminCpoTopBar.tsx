"use client";

import AdminPortalSwitchTabs from "@/components/admin/AdminPortalSwitchTabs";

/** Shown inside `/cpo/*` only when an admin opened it. A CPO login never sees this line. */
export default function AdminCpoTopBar({ adminEmail }: { adminEmail: string }) {
  return (
    <div className="bg-[#08264f] text-white px-[2%] max-md:px-[4%] py-2 flex flex-wrap items-center justify-between gap-2 text-[14px]">
      <span className="text-white/80 truncate">Admin · {adminEmail}</span>
      <AdminPortalSwitchTabs activePortal="cpo" variant="banner" />
    </div>
  );
}
