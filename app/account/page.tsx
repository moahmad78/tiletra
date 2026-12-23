"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { AddressesTab, GstTab, HelpTab, Hub, ProfileTab } from "@/components/fresh/account/tabs";

function Account() {
  const tab = useSearchParams().get("tab");
  if (tab === "addresses") return <AddressesTab />;
  if (tab === "gst") return <GstTab />;
  if (tab === "help") return <HelpTab />;
  if (tab === "profile") return <ProfileTab />;
  return (
    <>
      <div className="f-onphone"><Hub /></div>
      <div className="f-ondesk"><ProfileTab /></div>
    </>
  );
}

export default function AccountPage() {
  return <Suspense fallback={<div className="f-wait" role="status">Loading</div>}><Account /></Suspense>;
}
