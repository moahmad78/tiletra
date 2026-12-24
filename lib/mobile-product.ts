import { buildCustomerTierPrices } from "@/lib/tier-pricing";
import { marginLookup } from "@/lib/saved-items";

/**
 * What the customer app may see of an item. The database row also holds the vendor's own rate,
 * our commission and the edit history: none of that leaves the server.
 */
const PRIVATE_FIELDS = [
  "vendorRate",
  "commissionPct",
  "costPrice",
  "editHistory",
  "createdByAdminId",
  "updatedByAdminId",
  "createdByCpoId",
  "updatedByCpoId",
  "actorRole",
  "rejectionReason",
  "reviewReason",
  "vendorDeclaration",
  "priceTiers",
];
const PRIVATE_SPECS = ["costPrice", "buyRate", "vendorRate"];
const PRIVATE_ATTRIBUTES = ["colorRates", "colorImages", "colorDescriptions"];

function without(source: any, keys: string[]) {
  if (!source || typeof source !== "object" || Array.isArray(source)) return source;
  const copy = { ...source };
  for (const key of keys) delete copy[key];
  return copy;
}

/** The option columns start at these values when the vendor wrote nothing, so they are not facts. */
const UNSTATED = { weightKg: 2.5, piecesPerBox: 4, sqftPerBox: 1 };

function forCustomerApp<T>(row: T): T {
  if (!row) return row;
  const product: any = without(row, PRIVATE_FIELDS);
  product.specs = without(product.specs, PRIVATE_SPECS);
  if (Array.isArray(product.attributes)) {
    product.attributes = product.attributes.filter((a: any) => !PRIVATE_ATTRIBUTES.includes(a.key));
  }

  for (const key of ["material", "finish", "size", "thickness"]) {
    if (/^(standard|default)$/i.test(String(product[key] || "").trim())) product[key] = "";
  }
  if (product.look === product.name) product.look = "";

  const isTile = /tile|floor/i.test(product.categorySlug || "");
  if (!isTile) {
    if (Number(product.coverageRate) === 1) product.coverageRate = null;
    if (Number(product.conversionRatio) === 1) product.conversionRatio = null;
    if (product.piecesPerBox == null && Number(product.piecesPerUnit) === UNSTATED.piecesPerBox) product.piecesPerUnit = null;
  }

  if (Array.isArray(product.variants)) {
    product.variants = product.variants.map((v: any) => {
      const option = without(v, PRIVATE_FIELDS);
      option.variantSpecs = without(option.variantSpecs, PRIVATE_SPECS);
      if (product.weightKg == null && Number(option.weightKg) === UNSTATED.weightKg) option.weightKg = null;
      if (!isTile) {
        if (product.piecesPerBox == null && Number(option.piecesPerBox) === UNSTATED.piecesPerBox) option.piecesPerBox = null;
        if (Number(option.sqftPerBox) === UNSTATED.sqftPerBox) option.sqftPerBox = null;
      }
      return option;
    });
  }
  return product;
}

/** Rows need `variants` and `priceTiers`. Each option gets `tierPrices`: what the customer pays per unit for more. */
export async function forCustomers<T>(rows: T[]): Promise<T[]> {
  const marginOf = marginLookup();
  const out: T[] = [];
  for (const row of rows as any[]) {
    const seen: any = forCustomerApp(row);
    if (row.priceTiers?.length && Array.isArray(row.variants)) {
      const marginPct = await marginOf(row);
      const productRefRate = row.vendorRate != null ? Number(row.vendorRate) : null;
      seen.variants = seen.variants.map((v: any, i: number) => ({
        ...v,
        tierPrices: buildCustomerTierPrices({
          baseVendorRate: Number(row.variants[i].vendorRate ?? productRefRate ?? 0),
          productRefRate,
          tiers: row.priceTiers,
          variantId: v.id,
          marginPct,
        }).filter((t) => t.unitPrice < Number(v.sellingPrice ?? v.price ?? v.pricePerBox ?? 0)),
      }));
    }
    out.push(seen);
  }
  return out;
}

const PRIVATE_ORDER_FIELDS = [
  "vendorRate",
  "commissionAmount",
  "commissionRate",
  "marginPctApplied",
  "vendorPayoutAmount",
  "vendorPayoutSubtotal",
  "payoutId",
  "updatedByAdminId",
  "autoAcceptReason",
];

/** An order as its customer may see it: no vendor rate, commission or payout. */
export function orderForCustomer<T>(row: T): T {
  const order: any = without(row, ["updatedByAdminId", "autoAcceptReason"]);
  for (const list of ["items", "vendorSplits"]) {
    if (Array.isArray(order?.[list])) order[list] = order[list].map((x: any) => without(x, PRIVATE_ORDER_FIELDS));
  }
  return order;
}
