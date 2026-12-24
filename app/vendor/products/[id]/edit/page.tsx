"use client";

import { useParams } from "next/navigation";
import { useEffectiveVendor } from "@/hooks/useEffectiveVendor";
import ItemEditor from "@/components/vendor/ItemEditor";

export default function VendorEditProductPage() {
  const { id } = useParams<{ id: string }>();
  const { vendor } = useEffectiveVendor();
  return <ItemEditor vendor={vendor} productId={id} listHref="/vendor/products" />;
}
