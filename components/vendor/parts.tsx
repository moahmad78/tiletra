import type { Product } from "@/lib/data/products";
import { shownUnitPrice } from "@/lib/pricing";

export const rupees = (n: number) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

/** What customers see as the starting price: the cheapest option on sale. */
export function fromPrice(p: Product): string {
  const live = p.variants.filter((v) => v.active !== false);
  const prices = (live.length ? live : p.variants).map((v) => shownUnitPrice(v, p)).filter((n) => n > 0);
  if (prices.length === 0) return "No price";
  const low = Math.min(...prices);
  return `${prices.some((n) => n !== low) ? "From " : ""}${rupees(low)}`;
}

/** The size, colour and so on of one option, without the "Standard" fillers. */
export function optionName(v: { variantName?: string | null; size?: string; color?: string }): string {
  if (v.variantName) return v.variantName;
  return [v.size, v.color].filter((x) => x && !/^(standard|default|none)$/i.test(x)).join(" · ") || "One option";
}

export function itemState(p: Product): { label: string; tone: string } {
  if (p.approvalStatus === "rejected") return { label: "Needs a fix", tone: "bad" };
  if (p.approvalStatus === "pending") return { label: "Being checked", tone: "wait" };
  if (p.status === "paused") return { label: "Paused", tone: "" };
  if (p.status === "draft") return { label: "Draft", tone: "" };
  return { label: "On sale", tone: "ok" };
}
