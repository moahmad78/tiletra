import Link from "next/link";
import { FileText } from "lucide-react";

/** One line until the shop's papers are checked. */
export default function VendorKycBanner({ vendor }: { vendor: any }) {
  if (!vendor || !vendor.kycStatus || vendor.kycStatus === "verified") return null;
  const sent = vendor.kycStatus === "submitted";
  const again = vendor.kycStatus === "rejected";
  return (
    <div className="v-note">
      <FileText size={20} />
      <span>{sent ? "We are checking your papers." : again ? `Your papers need a change. ${vendor.kycNotes || ""}` : "Add your Aadhaar and PAN to get your payouts on time."}</span>
      <Link href="/vendor/settings?tab=kyc" className="v-btn small">{sent ? "See papers" : again ? "Send again" : "Add papers"}</Link>
    </div>
  );
}
