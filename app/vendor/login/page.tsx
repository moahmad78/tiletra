import { Metadata } from "next";
import ShopPage from "@/components/fresh/ShopPage";
import VendorLogin from "@/components/vendor/VendorLogin";
import { getCanonicalUrl } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Vendor login",
  description: "Log in to manage your IntriHub orders, stock and payments.",
  alternates: { canonical: getCanonicalUrl("/vendor/login") },
};

export default function VendorLoginPage() {
  return (
    <ShopPage page="sell">
      <VendorLogin />
    </ShopPage>
  );
}
