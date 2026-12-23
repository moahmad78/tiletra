import type { ReactNode } from "react";
import Link from "next/link";
import ShopPage from "@/components/fresh/ShopPage";
import { CIN, COMPANY_NAME, EMAIL, REGISTERED_OFFICE_STRING } from "@/lib/siteConfig";

export type PolicyTabId = "privacy" | "terms" | "returns" | "shipping" | "faq" | "contact";
export interface PolicySectionItem { id: string; title: string }

const PAGES: [PolicyTabId, string, string][] = [
  ["returns", "Returns", "/returns-policy"], ["shipping", "Shipping", "/shipping-policy"], ["privacy", "Privacy", "/privacy-policy"],
  ["terms", "Terms", "/terms"], ["faq", "Questions", "/faq"], ["contact", "Contact", "/contact"],
];

/** Frame of the policy pages: the list of policies beside the text. */
export default function PolicyLayout({ currentTab, title, lastUpdated = "August 2026", children }: {
  currentTab: PolicyTabId; title: string; categoryTag?: string; lastUpdated?: string; sections?: PolicySectionItem[]; children: ReactNode;
}) {
  return (
    <ShopPage page="policy">
      <div className="f-acc f-policy">
        <nav className="f-side f-card" aria-label="Policies">
          {PAGES.map(([id, name, href]) => <Link key={id} href={href} aria-current={id === currentTab ? "page" : undefined}>{name}</Link>)}
        </nav>
        <article className="f-card f-pad f-read f-legal">
          <h1 className="f-t">{title}</h1>
          <p className="f-mut">Updated {lastUpdated}</p>
          {children}
          <p className="f-mut f-firm">{COMPANY_NAME}, CIN {CIN}. {REGISTERED_OFFICE_STRING}. <a href={`mailto:${EMAIL}`}>{EMAIL}</a></p>
        </article>
      </div>
    </ShopPage>
  );
}
