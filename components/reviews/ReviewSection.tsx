"use client";

import { useState, useEffect, useCallback } from "react";
import { Star } from "lucide-react";
import { useAuthStore } from "@/lib/auth-store";
import ReviewCard, { ReviewCardItem } from "./ReviewCard";
import WriteReviewModal from "./WriteReviewModal";

interface ReviewSectionProps {
  productId: string;
  productName: string;
}

export default function ReviewSection({
  productId,
  productName,
}: ReviewSectionProps) {
  const { user } = useAuthStore();

  const [reviews, setReviews] = useState<ReviewCardItem[]>([]);
  const [stats, setStats] = useState({
    avgRating: 0,
    reviewCount: 0,
    distribution: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 } as Record<number, number>,
  });
  const [loading, setLoading] = useState(true);
  const [isEligible, setIsEligible] = useState(false);
  const [eligibleOrderId, setEligibleOrderId] = useState<string | undefined>(undefined);

  const [writeModalOpen, setWriteModalOpen] = useState(false);
  const [filterType, setFilterType] = useState<"all" | "media">("all");
  const [sortBy, setSortBy] = useState<"newest" | "highest" | "lowest">("newest");

  // Fetch reviews from API
  const fetchReviews = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch(
        `/api/products/${productId}/reviews?sort=${sortBy}&limit=50`
      );
      const data = await res.json();
      if (data.success) {
        setReviews(data.reviews || []);
        if (data.stats) {
          setStats(data.stats);
        }
      }
    } catch (err) {
      console.error("Error fetching reviews:", err);
    } finally {
      setLoading(false);
    }
  }, [productId, sortBy]);

  // Check buyer review eligibility
  const checkEligibility = useCallback(async () => {
    if (!user) {
      setIsEligible(false);
      return;
    }
    try {
      const res = await fetch(`/api/products/${productId}/reviews/eligibility`, {
        headers: {
          "x-user-id": user.id,
          "x-user-phone": user.phone || "",
        },
      });
      const data = await res.json();
      if (data.success && data.eligible && data.eligibleOrders.length > 0) {
        setIsEligible(true);
        setEligibleOrderId(data.eligibleOrders[0].id);
      } else {
        setIsEligible(false);
      }
    } catch (err) {
      console.error("Error checking review eligibility:", err);
      setIsEligible(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productId, user?.id]);

  useEffect(() => {
    fetchReviews();
  }, [fetchReviews]);

  useEffect(() => {
    checkEligibility();
  }, [checkEligibility]);

  // Client-side filtering
  const displayedReviews = reviews.filter((r) => {
    if (filterType === "media") {
      const hasMedia = (r.media && r.media.length > 0) || (r.images && r.images.length > 0);
      return hasMedia;
    }
    return true;
  });

  const totalCount = stats.reviewCount || reviews.length;
  const ratingValue = stats.avgRating || (totalCount > 0 ? (reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1) : 0);

  const canWrite = isEligible && <button type="button" className="f-cta f-ghost" onClick={() => setWriteModalOpen(true)}>Write a review</button>;

  return (
    <section className="f-sec">
      <div className="f-head">
        <h2>Reviews</h2>
        {totalCount > 0 && (
          <div className="f-acts">
            <label className="f-soft">Sort
              <select aria-label="Sort reviews" value={filterType === "media" ? "media" : sortBy} onChange={(e) => {
                if (e.target.value === "media") return setFilterType("media");
                setFilterType("all");
                setSortBy(e.target.value as typeof sortBy);
              }}>
                <option value="newest">Newest</option>
                <option value="highest">Highest</option>
                <option value="lowest">Lowest</option>
                <option value="media">With photos</option>
              </select>
            </label>
          </div>
        )}
      </div>
      <div className="f-card f-rev">
        <span className="f-big f-sm"><Star className="f-i f-c-star" /></span>
        <div className="f-g" role="status">
          {totalCount > 0 ? <><b>{ratingValue} out of 5</b><small>From people who bought it.</small></> : <><b>{loading ? "Loading reviews" : "No reviews yet"}</b><small>You can review it once it is delivered.</small></>}
        </div>
        {canWrite}
      </div>
      {displayedReviews.length > 0 && <div className="grid gap-3 mt-3 md:grid-cols-2">{displayedReviews.map((rev) => <ReviewCard key={rev.id} review={rev} />)}</div>}

      <WriteReviewModal
        productId={productId}
        productName={productName}
        orderId={eligibleOrderId}
        isOpen={writeModalOpen}
        onClose={() => setWriteModalOpen(false)}
        onSuccess={() => {
          fetchReviews();
          checkEligibility();
        }}
      />
    </section>
  );
}
