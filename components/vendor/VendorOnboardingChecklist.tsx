"use client";

import Link from "next/link";
import type { OnboardingProgress } from "@/lib/actions/vendor-onboarding";

const STEPS: Array<{ key: keyof OnboardingProgress; text: string; button: string; href: string }> = [
  { key: "hasProfile", text: "Add your shop photo and a few words about your shop.", button: "Complete shop", href: "/vendor/settings?tab=shop" },
  { key: "hasBankDetails", text: "Add your bank account so we can pay you.", button: "Add bank account", href: "/vendor/settings?tab=bank" },
  { key: "hasFirstProduct", text: "Add your first item to start selling.", button: "Add item", href: "/vendor/products/new" },
];

/** Only what the shop still has to do, one short line each. */
export default function VendorOnboardingChecklist({ progress }: { progress: OnboardingProgress }) {
  const left = STEPS.filter((s) => !progress[s.key]);
  return left.map((s) => (
    <div key={s.key} className="v-note"><span>{s.text}</span><Link href={s.href} className="v-btn small">{s.button}</Link></div>
  ));
}
