"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useCartToastStore } from "@/lib/cart-toast-store";
import { SafeImage } from "@/components/ui/SafeImage";
import { cn } from "@/lib/utils";

export default function AddToCartToast() {
  const { isOpen, productName, message, image, cartLink, toastKey, hideToast } = useCartToastStore();
  // Stays off the page until the first toast, so nothing loads for it.
  const [used, setUsed] = useState(false);
  useEffect(() => { if (isOpen) setUsed(true); }, [isOpen]);

  return (
    <div className="fx" role="status">
      {used && (
        <div className={cn("f-toast", isOpen && "f-up")}>
          {image && <div className="f-th"><SafeImage key={toastKey} src={image} variantSize={400} alt="" fill sizes="54px" className="object-cover" /></div>}
          <span><b>{productName}</b><small>{message || "Added to cart"}</small></span>
          {cartLink && <Link href="/cart" onClick={hideToast} tabIndex={isOpen ? 0 : -1}>View cart</Link>}
        </div>
      )}
    </div>
  );
}
