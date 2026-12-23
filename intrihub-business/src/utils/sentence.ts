/** "out_of_stock" -> "Out of stock" */
export function sentence(v?: string | null): string {
  const s = String(v ?? "").replace(/_/g, " ").toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}
