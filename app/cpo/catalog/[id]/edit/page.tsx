"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { selectCpoVendor } from "@/lib/cpo/auth";
import ItemEditor from "@/components/vendor/ItemEditor";

/** The same edit page the shop has, opened for the shop that owns the item. */
function Edit() {
  const { id } = useParams<{ id: string }>();
  const vendorId = useSearchParams().get("vendorId");
  const [state, setState] = useState<"wait" | "ready" | "failed">("wait");
  useEffect(() => {
    if (!vendorId) return;
    selectCpoVendor({ vendorId, reason: "Item edit" }).then((r) => {
      setState(r.success ? "ready" : "failed");
      window.dispatchEvent(new Event("cpo:changed"));
    }).catch(() => setState("failed"));
  }, [vendorId]);
  if (!vendorId || state === "failed") return <div className="v-empty"><b>Could not open this item</b><Link href="/cpo/catalog" className="v-btn">All items</Link></div>;
  if (state === "wait") return <p className="v-empty">Loading</p>;
  return <ItemEditor vendor={{ id: vendorId }} productId={id} listHref={`/cpo/catalog?vendorId=${vendorId}`} staff />;
}

export default function CpoEditItemPage() {
  return <Suspense><Edit /></Suspense>;
}
