"use client";

import { useEffect, useState } from "react";
import { Star } from "lucide-react";
import { useEffectiveVendor } from "@/hooks/useEffectiveVendor";
import { getVendorReviews } from "@/lib/actions/vendor";

type Row = Awaited<ReturnType<typeof getVendorReviews>>[number];

const Stars = ({ n }: { n: number }) => (
  <span className="v-stars" role="img" aria-label={`${n} out of 5`}>
    {[1, 2, 3, 4, 5].map((i) => <Star key={i} size={17} fill="currentColor" className={i <= n ? "on" : ""} />)}
  </span>
);

export default function VendorReviewsPage() {
  const { vendor } = useEffectiveVendor();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [stars, setStars] = useState(0);

  useEffect(() => {
    if (vendor?.id) getVendorReviews(vendor.id).then(setRows).catch(() => setRows([]));
  }, [vendor?.id]);

  const average = rows?.length ? (rows.reduce((n, r) => n + r.rating, 0) / rows.length).toFixed(1) : "";
  const list = (rows || []).filter((r) => !stars || r.rating === stars);
  return (
    <div className="v-gap">
      <div className="v-top"><h1>Reviews</h1>{average && <span className="v-row"><Stars n={Math.round(Number(average))} /> <b className="font-semibold">{average}</b></span>}</div>
      {rows && rows.length > 0 && (
        <div className="v-chips">
          {[0, 5, 4, 3, 2, 1].map((n) => <button key={n} type="button" aria-pressed={stars === n} onClick={() => setStars(n)}>{n ? `${n} star` : "All"}</button>)}
        </div>
      )}
      <section className="v-card">
        {!rows ? <p className="v-empty">Loading</p> : list.length === 0 ? <div className="v-empty"><b>No reviews {rows.length ? "with this rating" : "yet"}</b>{rows.length ? "" : "When a customer reviews your item, you will see it here."}</div> : list.map((r) => (
          <article key={r.id} className="v-item !items-start">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="v-pic" src={r.photo || "/placeholders/product.svg"} alt="" />
            <div className="v-name">
              <b>{r.item}</b>
              <span className="v-row my-1"><Stars n={r.rating} /> {r.name}, {new Date(r.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</span>
              {r.title && <p className="font-semibold">{r.title}</p>}
              {r.body && <p>{r.body}</p>}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {r.photos.length > 0 && <div className="v-row mt-2">{r.photos.map((x) => <img key={x} className="v-pic" src={x} alt="Photo from the customer" />)}</div>}
            </div>
          </article>
        ))}
      </section>
    </div>
  );
}
