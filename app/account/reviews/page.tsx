"use client";

import { useCallback, useEffect, useState } from "react";
import { Star } from "lucide-react";
import { toast } from "sonner";
import AccountPage from "@/components/fresh/account/AccountPage";
import { EmptyNote } from "@/components/fresh/parts";
import WriteReviewModal from "@/components/reviews/WriteReviewModal";
import { SafeImage } from "@/components/ui/SafeImage";
import { getMyReviews, type MyReview, type ToReview } from "@/lib/actions/my-account";
import { useAuthStore } from "@/lib/auth-store";
import { shortDate } from "@/lib/order-stage";

export default function MyReviewsPage() {
  const id = useAuthStore((s) => s.user?.id);
  const [data, setData] = useState<{ posted: MyReview[]; waiting: ToReview[] } | null>(null);
  const [writing, setWriting] = useState<ToReview | null>(null);
  const [asking, setAsking] = useState("");
  const load = useCallback(() => getMyReviews().then(setData).catch(() => setData((d) => d ?? { posted: [], waiting: [] })), []);
  useEffect(() => { if (id) void load(); }, [id, load]);

  const remove = async (r: MyReview) => {
    if (asking !== r.id) return setAsking(r.id);
    const j = await fetch(`/api/reviews/${r.id}`, { method: "DELETE" }).then((x) => x.json()).catch(() => null);
    if (j?.success) { toast.success("Review deleted"); void load(); } else toast.error(j?.error || "Could not delete the review.");
  };

  return (
    <AccountPage on="reviews" title="Reviews">
      {!data ? <div className="f-wait" role="status">Loading</div> : !data.posted.length && !data.waiting.length ? (
        <EmptyNote icon={<Star className="f-i" />} title="Nothing to rate yet" text="Items show here after they are delivered." href="/shop" action="Shop now" />
      ) : (
        <>
          {data.waiting.length > 0 && (
            <div className="f-card f-list">
              {data.waiting.map((w) => (
                <div key={w.productId} className="f-ln">
                  <SafeImage src={w.image} variantSize={400} alt="" width={76} height={76} />
                  <div className="f-g"><b>{w.name}</b><small>Delivered {shortDate(w.date)}</small></div>
                  <button type="button" className="f-soft" onClick={() => setWriting(w)}>Rate</button>
                </div>
              ))}
            </div>
          )}
          {data.posted.length > 0 && (
            <>
              <h2 className="f-mt2">Your reviews</h2>
              <div className="f-card f-list">
                {data.posted.map((r) => (
                  <div key={r.id} className="f-ln">
                    <SafeImage src={r.image} variantSize={400} alt="" width={76} height={76} />
                    <div className="f-g">
                      <b>{r.name}</b>
                      <small><span className="f-rate" role="img" aria-label={`${r.rating} of 5 stars`}>{"★".repeat(r.rating)}</span> {shortDate(r.date)}{r.hidden && ", not shown"}</small>
                      {r.body && <small>{r.body}</small>}
                    </div>
                    <button type="button" className="f-lnk f-del" onBlur={() => setAsking("")} onClick={() => remove(r)}>{asking === r.id ? "Sure?" : "Delete"}</button>
                  </div>
                ))}
              </div>
            </>
          )}
        </>
      )}
      {writing && <WriteReviewModal isOpen productId={writing.productId} productName={writing.name} orderId={writing.orderId} onClose={() => setWriting(null)} onSuccess={load} />}
    </AccountPage>
  );
}
