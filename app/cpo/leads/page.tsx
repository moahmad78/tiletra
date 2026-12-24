"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Inquiry from "@/components/helpdesk/Inquiry";

/** New vendors and their papers: the same list and KYC check the help desk uses. */
function Leads() {
  const open = useSearchParams().get("open");
  return (
    <div className="v-full">
      <Inquiry key={open || ""} title="New vendors" staffName="CPO" openFirst={open && /^[av]_[\w-]+$/.test(open) ? open : null} onChanged={() => window.dispatchEvent(new Event("cpo:changed"))} />
    </div>
  );
}

export default function CpoLeadsPage() {
  return <Suspense><Leads /></Suspense>;
}
