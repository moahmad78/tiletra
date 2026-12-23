"use client";

import { useState, useRef } from "react";
import { Camera, Film, Star, X } from "lucide-react";
import { Sheet } from "@/components/fresh/parts";
import { useAuthStore } from "@/lib/auth-store";
import { toast } from "sonner";

interface WriteReviewModalProps {
  productId: string;
  productName: string;
  orderId?: string;
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
  defaultRating?: number;
}

export default function WriteReviewModal({
  productId,
  productName,
  orderId: initialOrderId,
  isOpen,
  onClose,
  onSuccess,
  defaultRating = 5,
}: WriteReviewModalProps) {
  const { user } = useAuthStore();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [rating, setRating] = useState(defaultRating);
  const [hoverRating, setHoverRating] = useState<number | null>(null);
  const [body, setBody] = useState("");
  const [selectedFiles, setSelectedFiles] = useState<Array<{ file: File; preview: string; isVideo: boolean }>>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<string>("");

  if (!isOpen) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    if (selectedFiles.length + files.length > 5) {
      toast.error("You can upload a maximum of 5 photos or videos.");
      return;
    }

    const newFiles: Array<{ file: File; preview: string; isVideo: boolean }> = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const mime = file.type.toLowerCase();
      const isImage = mime.startsWith("image/");
      const isVideo = mime.startsWith("video/");

      if (!isImage && !isVideo) {
        toast.error(`Unsupported file: ${file.name}. Only JPG, PNG, WEBP, MP4, and MOV allowed.`);
        continue;
      }

      if (isImage && file.size > 8 * 1024 * 1024) {
        toast.error(`Image ${file.name} is larger than 8MB limit.`);
        continue;
      }

      if (isVideo && file.size > 50 * 1024 * 1024) {
        toast.error(`Video ${file.name} is larger than 50MB limit.`);
        continue;
      }

      const preview = URL.createObjectURL(file);
      newFiles.push({ file, preview, isVideo });
    }

    setSelectedFiles((prev) => [...prev, ...newFiles]);
  };

  const handleRemoveFile = (idx: number) => {
    setSelectedFiles((prev) => {
      const item = prev[idx];
      if (item) URL.revokeObjectURL(item.preview);
      return prev.filter((_, i) => i !== idx);
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!user) {
      toast.error("Please log in to submit a review.");
      return;
    }

    if (!body.trim()) {
      toast.error("Please write a few words describing your experience.");
      return;
    }

    let targetOrderId = initialOrderId;

    setIsSubmitting(true);
    setUploadStatus("Checking your order");

    try {
      // 1. If orderId not provided directly, look up eligible delivered order for this user & product
      if (!targetOrderId) {
        const eligRes = await fetch(`/api/products/${productId}/reviews/eligibility`, {
          headers: {
            "x-user-id": user.id,
            "x-user-phone": user.phone || "",
          },
        });
        const eligData = await eligRes.json();

        if (!eligData.success || !eligData.eligible || eligData.eligibleOrders.length === 0) {
          toast.error("You can only review products from delivered orders you've received.");
          setIsSubmitting(false);
          return;
        }

        targetOrderId = eligData.eligibleOrders[0].id;
      }

      // 2. Submit Review
      setUploadStatus("Posting");
      const createRes = await fetch("/api/reviews", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-id": user.id,
          "x-user-phone": user.phone || "",
        },
        body: JSON.stringify({
          productId,
          orderId: targetOrderId,
          rating,
          body: body.trim(),
        }),
      });

      const createData = await createRes.json();

      if (!createData.success || !createData.review) {
        toast.error(createData.error || "Failed to submit review.");
        setIsSubmitting(false);
        return;
      }

      const reviewId = createData.review.id;

      // 3. Upload Media if attached
      if (selectedFiles.length > 0) {
        setUploadStatus("Sending photos");
        const formData = new FormData();
        selectedFiles.forEach(({ file }) => {
          formData.append("files", file);
        });

        const mediaRes = await fetch(`/api/reviews/${reviewId}/media`, {
          method: "POST",
          headers: {
            "x-user-id": user.id,
          },
          body: formData,
        });

        const mediaData = await mediaRes.json();
        if (!mediaData.success) {
          toast.warning("Review published, but some media uploads had issues: " + (mediaData.error || ""));
        }
      }

      toast.success("Thank you. Your review is posted.");
      onSuccess?.();
      onClose();
    } catch (err: any) {
      console.error("Submit review error:", err);
      toast.error(err?.message || "An error occurred while submitting your review.");
    } finally {
      setIsSubmitting(false);
      setUploadStatus("");
    }
  };

  return (
    <Sheet open onClose={() => { if (!isSubmitting) onClose(); }} label="Rate this item">
      <h1 className="f-t">How was it?</h1>
      <p className="f-mut f-clip">{productName}</p>
      <form onSubmit={handleSubmit} className="f-stack">
        <div className="f-stars" role="radiogroup" aria-label="Rating" onMouseLeave={() => setHoverRating(null)}>
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} type="button" role="radio" aria-checked={n === rating} aria-label={`${n} ${n === 1 ? "star" : "stars"}`} className={n <= (hoverRating ?? rating) ? "f-lit" : ""} onMouseEnter={() => setHoverRating(n)} onClick={() => setRating(n)}>
              <Star className="f-i" />
            </button>
          ))}
        </div>
        <label className="f-f"><span>Your review</span><textarea rows={4} required value={body} onChange={(e) => setBody(e.target.value)} placeholder="Quality, finish, delivery" /></label>
        <div className="f-shots">
          {selectedFiles.map((x, i) => (
            <span key={x.preview}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {x.isVideo ? <Film className="f-i" /> : <img src={x.preview} alt="" />}
              <button type="button" onClick={() => handleRemoveFile(i)} aria-label="Remove"><X className="f-i" /></button>
            </span>
          ))}
          {selectedFiles.length < 5 && (
            <label><Camera className="f-i" />Photo or video<input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime" multiple onChange={handleFileChange} /></label>
          )}
        </div>
        <button className="f-cta f-w100" disabled={isSubmitting}>{isSubmitting ? uploadStatus || "Posting" : "Post review"}</button>
      </form>
    </Sheet>
  );
}
