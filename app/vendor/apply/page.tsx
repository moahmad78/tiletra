import { Metadata } from "next";
import ShopPage from "@/components/fresh/ShopPage";
import VendorApplyForm from "@/components/vendor/VendorApplyForm";
import { BASE_SITE_URL, getCanonicalUrl } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Become a Vendor Partner",
  description:
    "Sell building and interior materials on IntriHub in Bangalore. Reach customers directly, with assured payouts and weekly automated settlements.",
  alternates: {
    canonical: getCanonicalUrl("/vendor/apply"),
  },
  openGraph: {
    title: "Become a Vendor Partner | IntriHub",
    description:
      "Grow your construction supplies or interior retail business with IntriHub. Direct site orders from contractors, architects & homeowners.",
    url: getCanonicalUrl("/vendor/apply"),
    siteName: "IntriHub",
    images: [
      {
        url: `${BASE_SITE_URL}/images/intrihub-og-image.jpg`,
        width: 1200,
        height: 630,
        alt: "IntriHub Vendor Onboarding",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Become a Vendor Partner | IntriHub",
    description: "Sell construction and interior materials with express site delivery across Bangalore.",
    images: [`${BASE_SITE_URL}/images/intrihub-og-image.jpg`],
  },
};

export default function VendorApplyPage() {
  return (
    <ShopPage page="sell">
      <VendorApplyForm />
    </ShopPage>
  );
}
