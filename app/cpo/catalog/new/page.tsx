"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronRight, Search } from "lucide-react";
import DynamicProductUploadForm from "@/components/admin/DynamicProductUploadForm";
import { getCpoVendors } from "@/lib/actions/cpo";
import { selectCpoVendor } from "@/lib/cpo/auth";

/** Add an item for a shop: first the shop, then the same steps the shop sees. */
function NewItem() {
  const router = useRouter();
  const vendorId = useSearchParams().get("vendorId");
  const [vendors, setVendors] = useState<Awaited<ReturnType<typeof getCpoVendors>> | null>(null);
  const [ready, setReady] = useState("");
  const [find, setFind] = useState("");
  useEffect(() => { getCpoVendors({ status: "approved" }).then(setVendors).catch(() => setVendors([])); }, []);
  const vendor = vendors?.find((v) => v.id === vendorId);
  useEffect(() => {
    if (!vendor) return;
    selectCpoVendor({ vendorId: vendor.id, reason: "Add item" }).then((r) => {
      if (r.success) setReady(vendor.id);
      window.dispatchEvent(new Event("cpo:changed"));
    }).catch(() => {});
  }, [vendor]);

  if (!vendors) return <p className="v-empty">Loading</p>;
  if (vendor) {
    if (ready !== vendor.id) return <p className="v-empty">Loading</p>;
    return (
      <DynamicProductUploadForm
        key={vendor.id}
        vendorId={vendor.id}
        isAdminOrCpo
        onSuccessRedirectUrl={`/cpo/catalog?vendorId=${vendor.id}`}
        headerTitle="Add item"
        headerSubtitle={`For ${vendor.businessName}`}
        headerVendorSlot={<button type="button" className="v-btn small" onClick={() => router.push("/cpo/catalog/new")}>Another vendor</button>}
      />
    );
  }
  const q = find.trim().toLowerCase();
  const list = vendors.filter((v) => !q || `${v.businessName} ${v.category || ""} ${v.contactPhone}`.toLowerCase().includes(q));
  return (
    <div className="v-gap max-w-[760px] mx-auto">
      <div className="v-top"><div><h1>Add item</h1><p>Which vendor is it for?</p></div>
        <label className="v-find"><Search size={18} /><input autoFocus value={find} onChange={(e) => setFind(e.target.value)} placeholder="Search vendors" aria-label="Search vendors" /></label>
      </div>
      <section className="v-card">
        {list.length === 0 ? <p className="v-empty">No open shop with this name</p> : list.map((v) => (
          <button key={v.id} type="button" className="v-item w-full text-left hover:bg-[#f7f9fc]" onClick={() => router.push(`/cpo/catalog/new?vendorId=${v.id}`)}>
            <span className="v-name"><b>{v.businessName}</b><span>{v.category}</span></span>
            <span className="text-[15px] text-[#5b6b82]">{v._count.products} {v._count.products === 1 ? "item" : "items"}</span>
            <ChevronRight size={20} className="text-[#5b6b82]" />
          </button>
        ))}
      </section>
    </div>
  );
}

export default function CpoNewItemPage() {
  return <Suspense><NewItem /></Suspense>;
}
