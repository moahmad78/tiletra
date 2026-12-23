import type { ReactNode } from "react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { cn } from "@/lib/utils";

/** Frame of every shop page: header, content column, and the footer (which shows on the home page only). */
export default function ShopPage({ page, children }: { page: string; children: ReactNode }) {
  return (
    <div className="fx f-page" data-page={page}>
      <Header />
      <main className={cn("f-main f-w", page !== "home" && "f-pg")} data-page={page}>{children}</main>
      <Footer />
    </div>
  );
}
