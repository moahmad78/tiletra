import TaxInvoiceGenerator from "@/components/admin/TaxInvoiceGenerator";

export const metadata = {
  title: "Bills",
  description: "Official sequential tax invoice generator for marketplace vendors and manual orders",
};

export default function CpoInvoicePage() {
  return <TaxInvoiceGenerator backHref="/cpo" backLabel="Home" />;
}
