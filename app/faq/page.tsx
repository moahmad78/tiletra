import { Metadata } from "next";
import ShopPage from "@/components/fresh/ShopPage";
import Questions from "@/components/fresh/Questions";
import { Heading } from "@/components/fresh/parts";
import { INTRIHUB_FAQS } from "@/lib/data/faqs";
import JsonLd from "@/components/JsonLd";
import { getCanonicalUrl, generateBreadcrumbSchema, generateFAQSchema } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Frequently Asked Questions (FAQ)",
  description:
    "Answers about buying building and interior materials on IntriHub: delivery, payment, returns, bulk orders and selling with us.",
  alternates: {
    canonical: getCanonicalUrl("/faq"),
  },
  openGraph: {
    title: "Frequently Asked Questions | IntriHub",
    description:
      "Answers about delivery, payment, returns, bulk orders and selling on IntriHub.",
    url: getCanonicalUrl("/faq"),
    type: "website",
    siteName: "IntriHub",
  },
  twitter: {
    card: "summary_large_image",
    title: "Frequently Asked Questions | IntriHub",
    description: "Answers about delivery, payment, returns, bulk orders and selling on IntriHub.",
    images: ["https://www.intrihub.com/images/intrihub-og-image.jpg"],
  },
};

export default function FAQPage() {
  const breadcrumbsSchema = generateBreadcrumbSchema([
    { name: "Home", url: "/" },
    { name: "FAQ", url: "/faq" },
  ]);

  const faqSchema = generateFAQSchema(
    INTRIHUB_FAQS.map((f) => ({
      question: f.question,
      answer: f.answer,
    }))
  );

  return (
    <>
      <JsonLd data={breadcrumbsSchema} id="faq-breadcrumbs-schema" />
      <JsonLd data={faqSchema} id="faq-page-schema" />

      <ShopPage page="faq">
        <Heading title="Questions" />
        <Questions />
      </ShopPage>
    </>
  );
}
