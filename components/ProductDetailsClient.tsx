"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, BadgeCheck, Bell, RotateCcw, Truck, Wallet } from "lucide-react";
import { toast } from "sonner";
import type { Product, ProductVariant } from "@/lib/data/products";
import { useCartStore } from "@/lib/cart-store";
import { useAuthStore } from "@/lib/auth-store";
import { showCartToast } from "@/lib/cart-toast-store";
import { notifyWhenBack } from "@/lib/actions/back-in-stock";
import { getFrequentlyBoughtTogether, trackProductView } from "@/lib/recommendations";
import { formatPrice, formatUnitName, getProductPriceInfo } from "@/lib/formatters";
import { pluralUnit, unitPriceForQty } from "@/lib/tier-pricing";
import { useVariantOptions, type Option } from "@/lib/use-variant-options";
import { HURRY, firstChoice, isLowStock, isSoldOut } from "@/lib/stock";
import { resolveCanonicalCategorySlug } from "@/lib/redirects/category-map";
import ShopPage from "@/components/fresh/ShopPage";
import { Brand, Rail } from "@/components/fresh/parts";
import ItemGallery from "@/components/fresh/ItemGallery";
import CompactProductCard from "@/components/CompactProductCard";
import ReviewSection from "@/components/reviews/ReviewSection";
import RecentlyViewedSlider from "@/components/suggestions/RecentlyViewedSlider";
import { SafeImage } from "@/components/ui/SafeImage";
import { photoOf } from "@/components/fresh/CartControl";

interface Props {
  product: Product;
  relatedProducts: Product[];
  allProducts?: Product[];
}

type Row = [string, string | number | null | undefined | false];

// The upload form stores its colour bookkeeping next to the real details: customers see only the real ones.
const NOT_FOR_SHOPPERS = new Set(["colorhex", "selectedcolours", "colorimages", "colorrates", "colordescriptions"]);
function specRows(attrs: { key: string; value: unknown }[] = []): Row[] {
  const norm = (k: string) => String(k || "").toLowerCase().replace(/[^a-z]/g, "");
  const hasColour = attrs.some((a) => norm(a.key) === "colour");
  return attrs
    .filter((a) => {
      const v = String(a.value ?? "").trim();
      return v && v !== "{}" && v !== "[]" && !NOT_FOR_SHOPPERS.has(norm(a.key)) && !(norm(a.key) === "color" && hasColour);
    })
    .map((a) => [a.key, String(a.value)]);
}

function Specs({ title, rows }: { title: string; rows: Row[] }) {
  // Each fact once, and no filler such as "Standard".
  const shown = rows.filter(([k, v], i) => (v || v === 0) && !/^(standard|default)$/i.test(String(v).trim()) && rows.findIndex(([x, y]) => (y || y === 0) && String(x).toLowerCase() === String(k).toLowerCase()) === i);
  if (!shown.length) return null;
  return (
    <div>
      <h3>{title}</h3>
      <dl className="f-spec">{shown.map(([k, v]) => <div key={k} className="contents"><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    </div>
  );
}

const WARRANTY_FROM: Record<string, string> = { brand: " from the brand", seller: " from the shop" };

const isPhoto = (x: unknown): x is string => typeof x === "string" && !!x && !x.includes("placeholder");

export default function ProductDetailsClient({ product, relatedProducts, allProducts = [] }: Props) {
  const router = useRouter();
  const addItem = useCartStore((s) => s.addItem);
  const setBuyNowItem = useCartStore((s) => s.setBuyNowItem);
  const { isAuthenticated, openLoginModal } = useAuthStore();

  const [variant, setVariant] = useState<ProductVariant>(() => firstChoice(product.variants) || {
    id: "v-default", size: "Standard", finish: "", color: "", pricePerBox: product.pricePerBox || 0, pricePerSqft: 0, sqftPerBox: 0, stockBoxes: 0,
  });
  const [qty, setQty] = useState(1);
  const [photo, setPhoto] = useState(0);
  const [asked, setAsked] = useState(false);
  const { colour, size, heading } = useVariantOptions(product, variant);

  const photos = useMemo(() => {
    const own = (product.images || []).filter(isPhoto);
    const ofVariants = product.variants.map((v) => v.image).filter(isPhoto);
    const list = [...new Set(own.length ? own : ofVariants)];
    return list.length ? list : ["/placeholders/product.svg"];
  }, [product]);

  useEffect(() => trackProductView(product), [product]);

  const gone = product.status === "discontinued";
  const soldOut = isSoldOut(variant);
  const low = isLowStock(variant);
  const most = variant.allowBackorders ? 9999 : Math.max(1, Math.min(variant.stockBoxes || 1, variant.maxOrderQuantity || Infinity));
  const n = Math.min(qty, most);
  const unit = formatUnitName(variant.unit || product.unitOfSale || (/tile|stone/.test(product.categorySlug || "") ? "box" : "piece"));
  const units = (count: number) => `${count} ${pluralUnit(unit, count)}`;
  const base = variant.pricePerBox;
  const each = unitPriceForQty(base, variant.tierPrices, n);
  const total = each * n;
  const saved = Math.round((base - each) * n);
  const price = getProductPriceInfo(product, variant);
  const tiers = variant.tierPrices?.length ? [{ minQuantity: 1, unitPrice: base }, ...variant.tierPrices] : [];
  const covers = unit === "box" && variant.sqftPerBox > 1 ? variant.sqftPerBox : 0;

  const choose = (o: Option) => {
    if (!o.target) return;
    setVariant(o.target);
    setQty(1);
    const at = o.target.image ? photos.indexOf(o.target.image) : -1;
    if (at >= 0) setPhoto(at);
  };

  const add = () => {
    addItem(product, variant, n);
    showCartToast(product.name, n, low ? HURRY : undefined, photoOf(product, variant));
  };

  const buyNow = () => {
    // Only this item goes to checkout; the cart stays as it is.
    setBuyNowItem({ product, variant, quantity: n });
    if (!isAuthenticated) return openLoginModal({ type: "buy_now", data: { productId: product.id, variantId: variant.id, quantity: n } });
    router.push("/checkout?mode=direct");
  };

  const notify = async () => {
    if (!isAuthenticated) return openLoginModal();
    const res = await notifyWhenBack(product.id);
    if (res.needsLogin) return openLoginModal();
    if (!res.ok) return void toast.error("That did not work. Please try again.");
    setAsked(true);
    toast.success("We will tell you when it is back.");
  };

  const similar = useMemo(() => {
    const own = relatedProducts.filter((p) => p.id !== product.id);
    const used = new Set([product.id, ...own.map((p) => p.id)]);
    return own.length >= 5 ? own : [...own, ...allProducts.filter((p) => !used.has(p.id)).slice(0, 6 - own.length)];
  }, [relatedProducts, allProducts, product.id]);
  const alsoLike = useMemo(() => {
    const used = new Set([product.id, ...similar.map((p) => p.id)]);
    // Newest pick of each category first, so the row is not all one kind.
    const byKind = new Map<string, Product[]>();
    for (const p of allProducts) if (!used.has(p.id)) byKind.set(p.categorySlug, [...(byKind.get(p.categorySlug) || []), p]);
    const lists = [...byKind.values()];
    const out: Product[] = [];
    for (let i = 0; out.length < 12 && lists.some((l) => l[i]); i++) for (const l of lists) if (l[i]) out.push(l[i]);
    return out.slice(0, 12);
  }, [allProducts, similar, product.id]);
  const pair = useMemo(() => getFrequentlyBoughtTogether(product, allProducts), [product, allProducts]);

  const dim = product.dimensions;
  const sides = [dim?.lengthCm, dim?.widthCm, dim?.heightCm];
  // A lone side says nothing without the others, so it is named.
  const packedSize = sides.every(Boolean)
    ? `${sides.join(" × ")} cm`
    : ["long", "wide", "high"].map((side, i) => sides[i] && `${sides[i]} cm ${side}`).filter(Boolean).join(", ");
  const days = product.dispatchTimeDays ?? 2;
  const leaves = product.shippingMode === "instant" ? "60 to 90 minutes" : `Leaves in ${days} working ${days === 1 ? "day" : "days"}`;
  const chip = (o: Option, sw = false) => (
    <button key={o.label} type="button" role="radio" aria-checked={o.on} disabled={!o.target} className={sw ? "f-chip f-sw" : "f-chip"} onClick={() => choose(o)}>
      {sw && <i style={{ background: o.hex }} />}
      {o.label}
      {!sw && o.target && !o.on && (o.soldOut ? <small>Sold out</small> : o.target.pricePerBox !== base && <small>{formatPrice(o.target.pricePerBox)}</small>)}
    </button>
  );

  return (
    <ShopPage page="item">
      <div className="f-item">
        <ItemGallery product={product} photos={photos} at={Math.min(photo, photos.length - 1)} onPick={setPhoto} />
        <div className="f-idata">
          <div className="f-iinfo">
          <Link className="f-lnk" href={`/shop/${resolveCanonicalCategorySlug(product.categorySlug)}`}>{product.categoryName}</Link>
          <h1 className="f-t">{product.name}</h1>
          <div className="f-price notranslate" translate="no">
            <strong>{formatPrice(base)}</strong>{price.unitSuffix && <small>/{price.unitSuffix}</small>}{" "}
            {price.formattedMrp && price.discountPercent > 0 && <><s>{price.formattedMrp}</s> <b className="f-ok">{price.discountPercent}% off</b></>}
          </div>
          <p className="f-tax">All taxes included
            <span role="status" className={gone || soldOut ? "f-no" : low ? "f-hurry" : "f-ok"}>{gone ? "No longer sold" : soldOut ? "Out of stock" : low ? HURRY : "In stock"}</span>
          </p>

          {colour.length > 0 && <><h3>Colour <b>{variant.color}</b></h3><div className="f-chips" role="radiogroup" aria-label="Colour">{colour.map((o) => chip(o, true))}</div></>}
          {size.length > 0 && <><h3>{heading}</h3><div className="f-chips" role="radiogroup" aria-label={heading}>{size.map((o) => chip(o))}</div></>}

          </div>
          <div className="f-ibuy">
          {gone || soldOut ? (
            <div className="f-buy">
              {!gone && <button type="button" className="f-cta" onClick={notify} disabled={asked}><Bell className="f-i" />{asked ? "We will tell you" : "Notify me"}</button>}
              <a className="f-cta f-ghost" href="#similar">See similar</a>
            </div>
          ) : (
            <>
              <div className="f-qrow">
                <div>
                  <h3 className="f-cap1">{pluralUnit(unit, 2)}</h3>
                  <div className="f-qty" role="group" aria-label="How many">
                    <button type="button" aria-label="One less" disabled={n <= 1} onClick={() => setQty(n - 1)}>−</button>
                    <output>{n}</output>
                    <button type="button" aria-label="One more" disabled={n >= most} onClick={() => setQty(n + 1)}>+</button>
                  </div>
                </div>
                <div className="f-subt notranslate" translate="no">
                  <span>Subtotal</span>
                  <strong aria-live="polite">{formatPrice(total)}</strong>
                  <small>{n} × {formatPrice(each)}{saved > 0 && `, you save ${formatPrice(saved)}`}</small>
                </div>
              </div>
              {covers > 0 && <p className="f-mut f-cov">{units(n)} {n > 1 ? "cover" : "covers"} {Number((covers * n).toFixed(1))} sq ft</p>}
              {tiers.length > 1 && (
                <>
                  <h3>Buy more, save more</h3>
                  <div className="f-tiers">
                    {tiers.map((t, i) => {
                      const off = Math.round((1 - t.unitPrice / base) * 100);
                      const next = tiers[i + 1];
                      return (
                        <button key={t.minQuantity} type="button" disabled={t.minQuantity > most} aria-pressed={n >= t.minQuantity && !(next && n >= next.minQuantity)} onClick={() => setQty(Math.ceil(t.minQuantity))}>
                          <small>{i === 0 ? units(1) : `${Math.ceil(t.minQuantity)}+ ${pluralUnit(unit, 2)}`}</small>
                          <b>{formatPrice(t.unitPrice)}</b>
                          <small className="f-ok">{off > 0 ? `${off}% off` : " "}</small>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
              <div className="f-buy">
                <div className="f-mbar notranslate" translate="no"><strong>{formatPrice(total)}</strong><small>{units(n)}</small></div>
                <button type="button" id="add-to-cart-btn" className="f-cta f-ghost" onClick={add}>Add to cart</button>
                <button type="button" id="buy-now-btn" className="f-cta" onClick={buyNow}>Buy now</button>
              </div>
            </>
          )}

          </div>
          <div className="f-iextra">
          <ul className="f-facts">
            <li><Truck className="f-i f-c-truck" />{leaves}</li>
            <li><BadgeCheck className="f-i f-c-down" />100% genuine</li>
            {product.returnPolicyDays ? <li><RotateCcw className="f-i f-c-ret" />{product.returnPolicyDays}-day return</li> : null}
            {product.allowCod !== false && <li><Wallet className="f-i f-c-star" />Cash on delivery</li>}
          </ul>
          <a className="f-ask" href={`https://wa.me/917090120211?text=${encodeURIComponent(`Hi IntriHub, I need help with ${product.name}`)}`} target="_blank" rel="noopener noreferrer">
            <Brand name="whatsapp" /><b>Ask an expert</b><ArrowRight className="f-i" />
          </a>
          </div>
        </div>
      </div>

      <div className="f-card f-fold">
        <details open>
          <summary>Details</summary>
          <p className="whitespace-pre-line">{product.description}</p>
          <div className="f-specs">
            <Specs title="Item" rows={[...specRows(product.attributes), ["Material", product.material], ["Thickness", product.specs?.thickness || product.thickness], ["One box covers", covers ? `${covers} sq ft` : null], ["Sold by", unit]]} />
            <Specs title="Delivery" rows={[["Delivery time", leaves], ["Cash on delivery", product.allowCod !== false ? "Yes" : "No"], ["Free delivery", product.freeDeliveryAbove ? `Above ${formatPrice(product.freeDeliveryAbove)}` : null], ["Packed size", packedSize], ["Weight", dim?.packedWeightKg ? `${dim.packedWeightKg} kg` : null], ["In the box", product.inTheBox]]} />
            <Specs title="Returns" rows={[["Return in", product.returnPolicyDays ? `${product.returnPolicyDays} days` : "No returns"], ["Warranty", product.warrantyDuration ? `${product.warrantyDuration}${WARRANTY_FROM[product.warrantyType || ""] || ""}` : null], ["Broken on arrival", product.replacementAllowed ? "Free replacement" : null]]} />
            <Specs title="Bill" rows={[["Made in", product.countryOfOrigin ?? "India"], ["HSN code", product.hsnCode], ["GST bill", `Yes, ${product.gstPercent ?? 18}%`]]} />
          </div>
        </details>
      </div>

      {pair && !gone && !soldOut && (
        <section className="f-sec">
          <div className="f-head"><h2>Buy together</h2></div>
          <div className="f-card f-fbt">
            <div className="f-th2"><SafeImage src={photoOf(product, variant)} variantSize={400} alt="" fill sizes="92px" className="object-cover" /></div>
            <i>+</i>
            <Link href={`/product/${pair.slug}`} className="f-th2" aria-label={pair.name}><SafeImage src={photoOf(pair)} variantSize={400} alt="" fill sizes="92px" className="object-cover" /></Link>
            <div className="f-g"><b>{product.name}</b><b>{pair.name}</b></div>
            <strong className="notranslate" translate="no">{formatPrice(base + firstChoice(pair.variants)!.pricePerBox)}</strong>
            <button type="button" className="f-cta" onClick={() => { addItem(product, variant, 1); addItem(pair, firstChoice(pair.variants)!, 1); showCartToast(product.name, 2, "Both added to cart", photoOf(product, variant)); }}>Add both</button>
          </div>
        </section>
      )}

      <ReviewSection productId={product.id} productName={product.name} />
      <div id="similar"><Rail title="Similar" href={`/shop/${resolveCanonicalCategorySlug(product.categorySlug)}`}>{similar.map((p) => <CompactProductCard key={p.id} product={p} />)}</Rail></div>
      <Rail title="You may like" href="/shop">{alsoLike.map((p) => <CompactProductCard key={p.id} product={p} />)}</Rail>
      <RecentlyViewedSlider currentProductId={product.id} />
    </ShopPage>
  );
}
