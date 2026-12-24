import { firstVariant, unitPrice } from "../../src/utils/unitPrice";
import { showCartToast, showQuantityToast } from "../../src/store/cartToastStore";
import { goBack } from "../../src/utils/goBack";
import React, { useState, useRef, useMemo } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  useWindowDimensions,
  ActivityIndicator,
  Platform,
  StatusBar,
  TextInput,
  FlatList,
  Share,
  Alert,
} from "react-native";
import { Image } from "expo-image";
import { getDiscountPercent } from "../../src/utils/pricing";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQuery, useInfiniteQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  Share2,
  Heart,
  Star,
  ShieldCheck,
  Truck,
  ShoppingBag,
  Check,
  LayoutGrid,
  ChevronLeft,
  ChevronRight,
  MessageSquare,
  Edit3,
  Film,
  X as CloseIcon,
  Maximize2,
  Minus,
  Plus,
} from "lucide-react-native";
import { getProductDetails, getProducts } from "../../src/api/products";
import { getProductReviews, checkReviewEligibility, ReviewMedia } from "../../src/api/reviews";
import { WriteReviewModal } from "../../src/components/WriteReviewModal";
import { ImageZoomModal } from "../../src/components/ImageZoomModal";
import { useCartStore } from "../../src/store/cartStore";
import { useWishlistStore } from "../../src/store/wishlistStore";
import { useAuthStore } from "../../src/store/authStore";
import { usePostLoginStore } from "../../src/store/postLoginStore";
import { Product, ProductVariant } from "../../src/types";
import { ProductCard } from "../../src/components/ProductCard";
import { COLORS, SPACING, RADIUS, SHADOWS } from "../../src/constants/theme";
import { getImageUrl } from "../../src/constants/config";
import { resolveMobileColour } from "../../src/utils/colours";
import { useTranslation } from "../../src/store/i18nStore";

function getPriceUnitSuffix(product: any): string {
  const unit = (product?.unitOfSale || "").toLowerCase().trim();
  const catSlug = (product?.categorySlug || "").toLowerCase().trim();
  const catName = (product?.categoryName || "").toLowerCase().trim();

  if (
    unit === "sqft" ||
    unit === "sq.ft" ||
    unit === "sq_ft" ||
    catSlug.includes("granite") ||
    catName.includes("granite")
  ) {
    return "sqft";
  }

  if (
    unit === "box" ||
    catSlug.includes("tile") ||
    catName.includes("tile") ||
    catSlug === "tiles-stone"
  ) {
    return "box";
  }

  return unit ? unit : "";
}

const ProductGallery = React.memo(function ProductGallery({
  images,
  width,
  productTitle,
}: {
  images: string[];
  width: number;
  productTitle?: string;
}) {
  const { tText } = useTranslation();
  const [activeIndex, setActiveIndex] = useState(0);
  const [zoomModalVisible, setZoomModalVisible] = useState(false);
  const [zoomInitialIndex, setZoomInitialIndex] = useState(0);
  const scrollRef = useRef<any>(null);

  const handleScrollEnd = (e: any) => {
    const offsetX = e.nativeEvent.contentOffset.x;
    const idx = Math.round(offsetX / width);
    if (idx >= 0 && idx < images.length && idx !== activeIndex) {
      setActiveIndex(idx);
    }
  };

  const handleOpenZoom = (index: number) => {
    setZoomInitialIndex(index);
    setZoomModalVisible(true);
  };

  return (
    <View style={[styles.galleryWrapper, { width, height: width * 0.9 }]}>
      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        nestedScrollEnabled
        showsHorizontalScrollIndicator={false}
        bounces={false}
        overScrollMode="never"
        scrollEventThrottle={16}
        onMomentumScrollEnd={handleScrollEnd}
        style={{ width, height: width * 0.9 }}
      >
        {images.map((item, idx) => (
          <TouchableOpacity
            key={`product-img-${idx}-${item}`}
            style={{ width, height: width * 0.9 }}
            activeOpacity={0.95}
            onPress={() => handleOpenZoom(idx)}
          >
            <Image
              source={{ uri: item }}
              style={[styles.galleryImage, { width, height: width * 0.9 }]}
              contentFit="cover"
              cachePolicy="memory-disk"
            />
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Gallery Image Counter Badge */}
      {images.length > 1 && (
        <View style={styles.galleryCounterBadge}>
          <Text style={styles.galleryCounterText}>
            {activeIndex + 1} / {images.length}
          </Text>
        </View>
      )}

      {/* Tap to Zoom Badge */}
      <TouchableOpacity
        style={styles.tapToZoomBadge}
        activeOpacity={0.8}
        onPress={() => handleOpenZoom(activeIndex)}
      >
        <Maximize2 size={12} color="#FFFFFF" />
        <Text style={styles.tapToZoomText}>{tText("Tap to zoom")}</Text>
      </TouchableOpacity>

      {/* Left Arrow Navigation Button */}
      {images.length > 1 && activeIndex > 0 && (
        <TouchableOpacity
          style={[styles.galleryNavBtn, styles.galleryNavBtnLeft]}
          onPress={() => {
            const prev = activeIndex - 1;
            scrollRef.current?.scrollTo({ x: prev * width, animated: true });
            setActiveIndex(prev);
          }}
          activeOpacity={0.85}
        >
          <ChevronLeft size={18} color="#FFFFFF" />
        </TouchableOpacity>
      )}

      {/* Right Arrow Navigation Button */}
      {images.length > 1 && activeIndex < images.length - 1 && (
        <TouchableOpacity
          style={[styles.galleryNavBtn, styles.galleryNavBtnRight]}
          onPress={() => {
            const next = activeIndex + 1;
            scrollRef.current?.scrollTo({ x: next * width, animated: true });
            setActiveIndex(next);
          }}
          activeOpacity={0.85}
        >
          <ChevronRight size={18} color="#FFFFFF" />
        </TouchableOpacity>
      )}

      {/* Dots Indicator */}
      {images.length > 1 && (
        <View style={styles.dotsRow}>
          {images.map((_, idx) => (
            <TouchableOpacity
              key={`gallery-dot-${idx}`}
              activeOpacity={0.8}
              onPress={() => {
                scrollRef.current?.scrollTo({ x: idx * width, animated: true });
                setActiveIndex(idx);
              }}
              style={[
                styles.galleryDot,
                activeIndex === idx && styles.activeGalleryDot,
              ]}
            />
          ))}
        </View>
      )}

      {/* Fullscreen Interactive Zoom Modal */}
      <ImageZoomModal
        visible={zoomModalVisible}
        images={images}
        initialIndex={zoomInitialIndex}
        onClose={() => setZoomModalVisible(false)}
        title={productTitle}
      />
    </View>
  );
});

function renderBoldSegments(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  if (parts.length === 1) return text;

  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <Text key={i} style={styles.descBold}>
          {part.slice(2, -2)}
        </Text>
      );
    }
    return part;
  });
}

const FormattedDescription = React.memo(function FormattedDescription({
  content,
}: {
  content: string;
}) {
  if (!content) return null;

  const lines = content.split("\n");

  return (
    <View style={styles.descContainer}>
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) {
          return <View key={`desc-spacer-${idx}`} style={{ height: 6 }} />;
        }

        // Markdown headings: #, ##, ###, ####
        if (/^#{1,6}\s+/.test(trimmed)) {
          const headingText = trimmed.replace(/^#{1,6}\s+/, "");
          return (
            <Text key={`desc-h-${idx}`} style={styles.descHeading}>
              {headingText}
            </Text>
          );
        }

        // Markdown bullet points: - or *
        if (/^[-*]\s+/.test(trimmed)) {
          const bulletText = trimmed.replace(/^[-*]\s+/, "");
          return (
            <View key={`desc-b-${idx}`} style={styles.descBulletRow}>
              <Text style={styles.descBulletDot}>•</Text>
              <Text style={styles.descBulletText}>
                {renderBoldSegments(bulletText)}
              </Text>
            </View>
          );
        }

        return (
          <Text key={`desc-p-${idx}`} style={styles.descriptionText}>
            {renderBoldSegments(trimmed)}
          </Text>
        );
      })}
    </View>
  );
});

export default function ProductDetailScreen() {
  const { tText } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  const topPadding = Math.max(
    insets.top + (Platform.OS === "android" ? 6 : 8),
    Platform.OS === "android" ? (StatusBar.currentHeight || 24) + 6 : 48
  );
  const { items: cartItems, addItem, updateQuantity, getItemCount } = useCartStore();
  const { isWishlisted, toggleWishlist } = useWishlistStore();

  const [selectedVariant, setSelectedVariant] = useState<ProductVariant | null>(null);
  const [writeReviewOpen, setWriteReviewOpen] = useState(false);
  const [startRating, setStartRating] = useState(0);
  const isLoggedIn = useAuthStore((st) => st.isAuthenticated);
  const [activeMediaModal, setActiveMediaModal] = useState<ReviewMedia | null>(null);

  // 1. Fetch Current Product Details
  const { data, isLoading, error } = useQuery({
    queryKey: ["mobile-product-details", id],
    queryFn: () => getProductDetails(id),
    enabled: Boolean(id),
  });

  const product = data?.product;
  const wishlisted = isWishlisted(product?.id || "");
  const cartItemCount = getItemCount();

  // 2. Fetch Similar Products in the same category (excludes current product)
  const { data: similarData, isLoading: similarLoading } = useQuery({
    queryKey: ["mobile-similar-products", product?.categorySlug, id],
    queryFn: () => getProducts({ category: product?.categorySlug, limit: 14 }),
    enabled: Boolean(product?.categorySlug),
  });

  const similarProducts = (similarData?.products || []).filter(
    (p: Product) => p.id !== product?.id
  );

  // 3. Infinite Query for Full Catalog Below (You May Also Like)
  const {
    data: infiniteCatalogData,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useInfiniteQuery({
    queryKey: ["mobile-explore-catalog-infinite", id],
    queryFn: ({ pageParam = 1 }) => getProducts({ page: pageParam, limit: 250 }),
    initialPageParam: 1,
    getNextPageParam: (lastPage) => {
      if (lastPage.pagination?.hasMore) {
        return lastPage.pagination.page + 1;
      }
      return undefined;
    },
  });

  const catalogProducts =
    (infiniteCatalogData?.pages.flatMap((page) => page.products) || []).filter(
      (p, i, all) => p.id !== product?.id && all.findIndex((x) => x.id === p.id) === i
    );

  // 4. Fetch Reviews & Check Eligibility for Current Product
  const { data: reviewsData, refetch: refetchReviews } = useQuery({
    queryKey: ["mobile-product-reviews", id],
    queryFn: () => getProductReviews(id),
    enabled: Boolean(id),
  });

  const { data: eligibilityData, refetch: refetchEligibility } = useQuery({
    queryKey: ["mobile-review-eligibility", id, isLoggedIn],
    queryFn: () => checkReviewEligibility(id),
    enabled: Boolean(id) && isLoggedIn,
  });

  const reviewsList = reviewsData?.reviews || [];
  // Real reviews only: the product row carries a default rating that no customer gave.
  const reviewStats = reviewsData?.stats || {
    avgRating: 0,
    reviewCount: 0,
    distribution: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
  };
  const hasReviews = reviewStats.reviewCount > 0 && reviewStats.avgRating > 0;
  const isReviewEligible = eligibilityData?.eligible && (eligibilityData?.eligibleOrders?.length || 0) > 0;
  const eligibleOrderId = eligibilityData?.eligibleOrders?.[0]?.id;

  // Pricing calculation matching Home page ProductCard
  const activeVariant = selectedVariant || firstVariant(product);
  const price = unitPrice(product, activeVariant);

  const existingMrp = activeVariant?.mrp ?? product?.mrp ?? null;
  let mrp: number | null = null;
  if (existingMrp !== null && Number(existingMrp) > price) {
    mrp = Number(existingMrp);
  }

  const discountPercent = mrp !== null ? getDiscountPercent(mrp, price) : 0;
  const hasDiscount = discountPercent > 0;
  const unitSuffix = product ? getPriceUnitSuffix(product) : "";

  const formattedPrice = "₹" + price.toLocaleString("en-IN");
  const formattedMrp = mrp ? "₹" + mrp.toLocaleString("en-IN") : null;

  const rawImages =
    product?.images && product.images.length > 0
      ? product.images
      : ["/images/placeholder-product.svg"];
  const images = rawImages.map((img) => getImageUrl(img));



  // The chosen option's line in the cart, if it is there already
  const cartLine = product
    ? cartItems.find((i) => i.id === `${product.id}_${activeVariant?.id || "default"}`)
    : undefined;

  const handleAddToCart = () => {
    if (!product) return;
    addItem(product, activeVariant, 1);
    showCartToast(product.name, images[0], "cart", 1);
  };

  const changeQuantity = (by: number) => {
    if (!product || !cartLine) return;
    updateQuantity(cartLine.id, cartLine.quantity + by);
    showQuantityToast(product.name, images[0], cartLine.quantity, cartLine.quantity + by);
  };

  const handleBuyNow = () => {
    if (!product) return;
    // Already in the cart: buy what is there instead of adding one more.
    if (!cartLine) addItem(product, activeVariant, 1);
    // Guests can browse, add to cart and wishlist, but buying needs an account.
    if (!useAuthStore.getState().isAuthenticated) {
      Alert.alert(
        tText("Login to Buy"),
        tText("Please log in to place your order. Your item is saved in the cart."),
        [
          { text: tText("Not now"), style: "cancel" },
          {
            text: tText("Login"),
            onPress: () => {
              usePostLoginStore.getState().setRedirect("/(tabs)/cart");
              router.push("/(auth)/login");
            },
          },
        ]
      );
      return;
    }
    router.push("/(tabs)/cart");
  };

  // Anyone can tap to rate; only people who received the item can post (the server checks it too).
  const handleRate = (stars = 0) => {
    if (!product) return;
    if (!isLoggedIn) {
      Alert.alert(tText("Login to rate"), tText("Please log in to rate this item."), [
        { text: tText("Not now"), style: "cancel" },
        {
          text: tText("Login"),
          onPress: () => {
            usePostLoginStore.getState().setRedirect(`/product/${id}`);
            router.push("/(auth)/login");
          },
        },
      ]);
      return;
    }
    if (!isReviewEligible) {
      Alert.alert(
        tText("Rate after delivery"),
        tText("You can rate an item once your order is delivered. Each order can be rated once.")
      );
      return;
    }
    setStartRating(stars);
    setWriteReviewOpen(true);
  };

  const handleShare = async () => {
    if (!product) return;
    try {
      await Share.share({
        message: `Check out ${product.name} on Intrihub: https://www.intrihub.com/product/${product.id}`,
        title: product.name,
      });
    } catch {}
  };

  const handleEndReached = () => {
    if (hasNextPage && !isFetchingNextPage) {
      fetchNextPage();
    }
  };

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  if (!product) {
    return (
      <View style={styles.loadingContainer}>
        <Text style={styles.errorTitle}>{tText("Product Not Found")}</Text>
        <TouchableOpacity style={styles.backBtn} onPress={() => goBack("/(tabs)/categories")}>
          <Text style={styles.backBtnText}>{tText("Go Back")}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // Header component for primary FlatList
  const renderHeader = () => (
    <View>
      {/* Product Image Gallery */}
      <ProductGallery images={images} width={width} productTitle={product.name} />

      {/* Product Details Card */}
      <View style={styles.detailsCard}>
        <Text style={styles.productName}>{product.name}</Text>

        {/* Rating given by real customers, or a way to give the first one */}
        {hasReviews ? (
          <View style={styles.ratingRow}>
            <View style={styles.ratingBadge}>
              <Star size={12} color="#f59e0b" fill="#f59e0b" />
              <Text style={styles.ratingText}>{Number(reviewStats.avgRating).toFixed(1)}</Text>
            </View>
            <Text style={styles.ratingCount}>
              ({reviewStats.reviewCount} {reviewStats.reviewCount === 1 ? tText("Verified Review") : tText("Verified Reviews")})
            </Text>
          </View>
        ) : reviewsData?.success ? (
          <TouchableOpacity style={styles.ratingRow} onPress={() => handleRate()} activeOpacity={0.7} hitSlop={{ top: 8, bottom: 8 }}>
            {[1, 2, 3, 4, 5].map((n) => (
              <Star key={n} size={15} color="#f59e0b" style={{ marginRight: 2 }} />
            ))}
            <Text style={styles.rateLink}>{tText("Rate this item")}</Text>
          </TouchableOpacity>
        ) : null}

        {/* Pricing Row matching Home Page */}
        <View style={styles.pricingRow}>
          <Text style={styles.pricePerSqft}>{formattedPrice}</Text>
          {unitSuffix ? <Text style={styles.unitText}>/{unitSuffix}</Text> : null}

          {formattedMrp && (
            <Text style={styles.mrpText}>{formattedMrp}</Text>
          )}

          {discountPercent > 0 && (
            <View style={styles.discountPill}>
              <Text style={styles.discountText}>{discountPercent}{tText("% OFF")}</Text>
            </View>
          )}
        </View>

        <Text style={styles.taxNote}>{tText("Inclusive of all taxes")}</Text>
      </View>



      {/* Available Sizes, Finishes & Colour Swatches (Variants) */}
      {product.variants && product.variants.length > 0 && (
        <View style={styles.sectionCard}>
          <Text style={styles.sectionHeading}>{tText("Options & Finishes")}</Text>
          <View style={styles.variantsRow}>
            {product.variants.map((v) => {
              const isSelected =
                selectedVariant?.id === v.id || (!selectedVariant && v.id === activeVariant?.id);
              const colorInfo = resolveMobileColour(v.color, v.colorHex);

              return (
                <TouchableOpacity
                  key={v.id}
                  style={[styles.variantChip, isSelected && styles.activeVariantChip]}
                  onPress={() => setSelectedVariant(v)}
                  activeOpacity={0.7}
                >
                  {v.color && v.color !== "Standard" ? (
                    <View
                      style={{
                        width: 14,
                        height: 14,
                        borderRadius: 7,
                        backgroundColor: colorInfo.hex,
                        borderWidth: 1,
                        borderColor: "rgba(0,0,0,0.15)",
                        marginRight: 6,
                      }}
                    />
                  ) : null}
                  <Text
                    style={[
                      styles.variantChipText,
                      isSelected && styles.activeVariantChipText,
                    ]}
                  >
                    {v.name || v.attributeValue || `${v.size}${v.finish ? ` - ${v.finish}` : ""}`}
                  </Text>
                  {unitPrice(product, v) > 0 ? (
                    <Text
                      style={[
                        styles.variantPriceText,
                        isSelected && styles.activeVariantPriceText,
                      ]}
                    >
                      ₹{unitPrice(product, v).toLocaleString("en-IN")}{unitSuffix ? `/${unitSuffix}` : ""}
                    </Text>
                  ) : null}
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      )}

      {/* Packaging & Unit Information */}
      {(product.coverageRate || product.conversionRatio || product.piecesPerUnit || selectedVariant?.sqftPerBox) ? (
        <View style={styles.sectionCard}>
          <Text style={styles.sectionHeading}>{tText("Packaging & Unit Details")}</Text>
          <View style={styles.specRow}>
            <Text style={styles.specKey}>{tText("Selling Unit")}</Text>
            <Text style={styles.specValue}>{product.unitOfSale?.toUpperCase() || "BOX"}</Text>
          </View>
          {product.coverageRate || selectedVariant?.sqftPerBox ? (
            <View style={styles.specRow}>
              <Text style={styles.specKey}>{tText("Coverage per")} {product.unitOfSale || "Box"}</Text>
              <Text style={styles.specValue}>{product.coverageRate || selectedVariant?.sqftPerBox} {tText("Sq.Ft")}</Text>
            </View>
          ) : null}
          {product.piecesPerUnit || selectedVariant?.piecesPerBox ? (
            <View style={styles.specRow}>
              <Text style={styles.specKey}>{tText("Pieces per")} {product.unitOfSale || "Box"}</Text>
              <Text style={styles.specValue}>{product.piecesPerUnit || selectedVariant?.piecesPerBox || 4} {tText("Pieces")}</Text>
            </View>
          ) : null}
          {product.weightKg || selectedVariant?.weightKg ? (
            <View style={styles.specRow}>
              <Text style={styles.specKey}>{tText("Gross Weight")}</Text>
              <Text style={styles.specValue}>{product.weightKg || selectedVariant?.weightKg} {tText("kg")}</Text>
            </View>
          ) : null}
        </View>
      ) : null}

      {/* Product Specifications */}
      <View style={styles.sectionCard}>
        <Text style={styles.sectionHeading}>{tText("Specifications")}</Text>
        {product.brand ? (
          <View style={styles.specRow}>
            <Text style={styles.specKey}>{tText("Brand")}</Text>
            <Text style={styles.specValue}>{product.brand}</Text>
          </View>
        ) : null}
        <View style={styles.specRow}>
          <Text style={styles.specKey}>{tText("Category")}</Text>
          <Text style={styles.specValue}>{product.categoryName}</Text>
        </View>
        {product.material ? (
          <View style={styles.specRow}>
          <Text style={styles.specKey}>{tText("Material")}</Text>
          <Text style={styles.specValue}>{product.material}</Text>
          </View>
        ) : null}
        {product.finish ? (
          <View style={styles.specRow}>
          <Text style={styles.specKey}>{tText("Finish")}</Text>
          <Text style={styles.specValue}>{product.finish}</Text>
          </View>
        ) : null}
        {product.size ? (
          <View style={styles.specRow}>
          <Text style={styles.specKey}>{tText("Dimensions")}</Text>
          <Text style={styles.specValue}>{product.size}</Text>
          </View>
        ) : null}
        {product.thickness ? (
          <View style={styles.specRow}>
          <Text style={styles.specKey}>{tText("Thickness")}</Text>
          <Text style={styles.specValue}>{product.thickness}</Text>
          </View>
        ) : null}
        {product.grade ? (
          <View style={styles.specRow}>
            <Text style={styles.specKey}>{tText("Grade / Quality")}</Text>
            <Text style={styles.specValue}>{product.grade}</Text>
          </View>
        ) : null}
        {product.warranty ? (
          <View style={styles.specRow}>
            <Text style={styles.specKey}>{tText("Warranty")}</Text>
            <Text style={styles.specValue}>{product.warranty}</Text>
          </View>
        ) : null}
        {product.hsnCode ? (
          <View style={styles.specRow}>
            <Text style={styles.specKey}>{tText("HSN Code")}</Text>
            <Text style={styles.specValue}>{product.hsnCode}</Text>
          </View>
        ) : null}
        {product.look ? (
          <View style={styles.specRow}>
            <Text style={styles.specKey}>{tText("Look & Feel")}</Text>
            <Text style={styles.specValue}>{product.look}</Text>
          </View>
        ) : null}
      </View>

      {/* Product Overview Description */}
      {product.description ? (
        <View style={styles.sectionCard}>
          <Text style={styles.sectionHeading}>{tText("Product Overview")}</Text>
          <FormattedDescription content={product.description} />
        </View>
      ) : null}

      {/* ── Customer Ratings & Reviews Section ── */}
      <View style={styles.sectionCard}>
        <View style={styles.reviewsHeaderRow}>
          <Text style={[styles.sectionHeading, { marginBottom: 0 }]}>
            {hasReviews ? tText("Customer Reviews") : tText("Rate this item")}
          </Text>
          {hasReviews && (
            <TouchableOpacity style={styles.writeReviewBtn} onPress={() => handleRate()} activeOpacity={0.8}>
              <Edit3 size={13} color="#FFFFFF" style={{ marginRight: 4 }} />
              <Text style={styles.writeReviewBtnText}>{tText("Write Review")}</Text>
            </TouchableOpacity>
          )}
        </View>

        {!hasReviews ? (
          <View>
            <View style={styles.rateStars}>
              {[1, 2, 3, 4, 5].map((n) => (
                <TouchableOpacity key={n} style={styles.rateStar} onPress={() => handleRate(n)} activeOpacity={0.6} accessibilityLabel={`${n} / 5`}>
                  <Star size={32} color="#f59e0b" strokeWidth={1.6} />
                </TouchableOpacity>
              ))}
            </View>
            <Text style={styles.rateNote}>{tText("Be the first to review")}</Text>
          </View>
        ) : (
          <View style={{ marginTop: 12 }}>
            {/* Rating Summary Score & Bars */}
            <View style={styles.ratingSummaryRow}>
              <View style={styles.ratingScoreCol}>
                <Text style={styles.bigScoreText}>
                  {reviewStats.avgRating > 0 ? reviewStats.avgRating.toFixed(1) : "0.0"}
                </Text>
                <View style={styles.starsRowCompact}>
                  {[1, 2, 3, 4, 5].map((s) => (
                    <Star
                      key={s}
                      size={14}
                      color={s <= Math.round(reviewStats.avgRating) ? "#F59E0B" : "#cfd8e5"}
                      fill={s <= Math.round(reviewStats.avgRating) ? "#F59E0B" : "none"}
                    />
                  ))}
                </View>
                <Text style={styles.ratingOutOfText}>{tText("out of 5 stars")}</Text>
              </View>

              {/* Distribution Bars */}
              <View style={styles.distributionCol}>
                {[5, 4, 3, 2, 1].map((star) => {
                  const count = (reviewStats.distribution as Record<number, number>)?.[star] || 0;
                  const total = reviewStats.reviewCount || reviewsList.length || 1;
                  const percent = Math.round((count / total) * 100);

                  return (
                    <View key={star} style={styles.distRow}>
                      <Text style={styles.distStarText}>{star}★</Text>
                      <View style={styles.distTrack}>
                        <View style={[styles.distFill, { width: `${percent}%` }]} />
                      </View>
                      <Text style={styles.distCountText}>{count}</Text>
                    </View>
                  );
                })}
              </View>
            </View>

            {/* Individual Reviews List */}
            <View style={styles.reviewsListContainer}>
              {reviewsList.slice(0, 10).map((rev) => (
                <View key={rev.id} style={styles.reviewCardItem}>
                  <View style={styles.reviewTopRow}>
                    <View style={{ flex: 1 }}>
                      <View style={styles.reviewerMetaRow}>
                        <Text style={styles.reviewerName}>{rev.author}</Text>
                        <View style={styles.verifiedBadgeMobile}>
                          <ShieldCheck size={11} color="#0b7a4b" />
                          <Text style={styles.verifiedBadgeTextMobile}>{tText("Verified")}</Text>
                        </View>
                      </View>
                      <Text style={styles.reviewDateMobile}>
                        {new Date(rev.createdAt).toLocaleDateString("en-IN", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })}
                      </Text>
                    </View>

                    <View style={styles.ratingBadgeMobile}>
                      <Star size={11} color="#F59E0B" fill="#F59E0B" />
                      <Text style={styles.ratingBadgeTextMobile}>{rev.rating}.0</Text>
                    </View>
                  </View>

                  {rev.title ? (
                    <Text style={styles.reviewTitleMobile}>{rev.title}</Text>
                  ) : null}

                  {rev.body ? (
                    <Text style={styles.reviewBodyMobile}>{rev.body}</Text>
                  ) : null}

                  {/* Attached Photos / Videos */}
                  {rev.media && rev.media.length > 0 && (
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.mediaGalleryMobile}>
                      {rev.media.map((m) => (
                        <TouchableOpacity
                          key={m.id}
                          style={styles.reviewMediaThumbWrap}
                          onPress={() => setActiveMediaModal(m)}
                          activeOpacity={0.85}
                        >
                          {m.type === "VIDEO" ? (
                            <View style={styles.videoThumbMobile}>
                              <Film size={18} color="#F26522" />
                            </View>
                          ) : (
                            <Image source={{ uri: m.url }} style={styles.reviewMediaImg} contentFit="cover" />
                          )}
                        </TouchableOpacity>
                      ))}
                    </ScrollView>
                  )}
                </View>
              ))}
            </View>
          </View>
        )}
      </View>

      {/* TASK 1: Similar Products Horizontal Carousel (Same Category, excludes current) */}
      {similarProducts.length > 0 && (
        <View style={styles.similarSection}>
          <View style={styles.similarSectionHeader}>
            <View>
              <Text style={styles.sectionHeading}>{tText("Similar Products")}</Text>
              <Text style={styles.similarSub}>
                {tText("More choices in")} {product.categoryName || "this category"}
              </Text>
            </View>
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.similarScrollContent}
          >
            {similarProducts.map((p) => (
              <ProductCard key={p.id} product={p as any} horizontal />
            ))}
          </ScrollView>
        </View>
      )}

      {/* TASK 2: Explore More Products Header */}
      <View style={styles.exploreCatalogHeader}>
        <View style={styles.exploreCatalogTitleRow}>
          <LayoutGrid size={16} color={COLORS.accentOrange} style={{ marginRight: 6 }} />
          <Text style={styles.exploreCatalogTitle}>{tText("You May Also Like")}</Text>
        </View>
        <Text style={styles.exploreCatalogSubtitle}>
          {tText("Explore full construction & interior supply catalog")} </Text>
      </View>
    </View>
  );

  return (
    <View style={styles.container}>
      {/* Top Floating Navbar */}
      <View style={[styles.navbar, { paddingTop: topPadding }]}>
        <TouchableOpacity
          style={styles.navIconBtn}
          onPress={() => goBack("/(tabs)/categories")}
          activeOpacity={0.8}
        >
          <ArrowLeft size={20} color={COLORS.text} />
        </TouchableOpacity>

        <View style={styles.navRight}>
          <TouchableOpacity
            style={styles.navIconBtn}
            onPress={handleShare}
            activeOpacity={0.8}
          >
            <Share2 size={19} color={COLORS.text} />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.navIconBtn}
            onPress={() => {
              toggleWishlist(product as any);
              showCartToast(product.name, images[0], wishlisted ? "wishlistRemoved" : "wishlist");
            }}
            activeOpacity={0.8}
          >
            <Heart
              size={20}
              color={wishlisted ? COLORS.accentRed : COLORS.text}
              fill={wishlisted ? COLORS.accentRed : "none"}
            />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.navIconBtn}
            onPress={() => router.push("/(tabs)/cart")}
            activeOpacity={0.8}
          >
            <ShoppingBag size={20} color={COLORS.text} />
            {cartItemCount > 0 && (
              <View style={styles.navBadge}>
                <Text style={styles.navBadgeText}>{cartItemCount}</Text>
              </View>
            )}
          </TouchableOpacity>
        </View>
      </View>

      {/* Write Review Modal */}
      {product && (
        <WriteReviewModal
          visible={writeReviewOpen}
          productId={product.id}
          productName={product.name}
          orderId={eligibleOrderId}
          initialRating={startRating}
          onClose={() => setWriteReviewOpen(false)}
          onSuccess={() => {
            refetchReviews();
            refetchEligibility();
          }}
        />
      )}

      {/* Media Fullscreen Preview Modal */}
      {activeMediaModal && (
        <View style={styles.mediaModalOverlay}>
          <TouchableOpacity
            style={styles.mediaModalCloseBtn}
            onPress={() => setActiveMediaModal(null)}
          >
            <CloseIcon size={24} color="#FFFFFF" />
          </TouchableOpacity>
          <View style={styles.mediaModalContent}>
            <Image
              source={{ uri: activeMediaModal.url }}
              style={styles.mediaModalImage}
              contentFit="contain"
            />
          </View>
        </View>
      )}

      {/* Root Infinite-Scroll FlatList (Zero Nesting Conflict) */}
      <FlatList
        data={catalogProducts}
        keyExtractor={(item: Product, idx) => `${item.id}-${idx}`}
        numColumns={2}
        nestedScrollEnabled={true}
        ListHeaderComponent={renderHeader}
        renderItem={({ item }: { item: Product }) => (
          <View style={styles.gridCardWrapper}>
            <ProductCard product={item} />
          </View>
        )}
        onEndReached={handleEndReached}
        onEndReachedThreshold={0.5}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        ListFooterComponent={
          <View style={styles.footerContainer}>
            {isFetchingNextPage ? (
              <View style={styles.footerLoading}>
                <ActivityIndicator size="small" color={COLORS.primary} />
                <Text style={styles.footerLoadingText}>{tText("Loading more products...")}</Text>
              </View>
            ) : !hasNextPage && catalogProducts.length > 0 ? (
              <Text style={styles.endOfListText}>
                {tText("You've reached the end of the collection")} </Text>
            ) : null}
            <View style={{ height: 90 }} />
          </View>
        }
      />

      {/* Sticky Bottom Action Bar */}
      <View style={styles.bottomBar}>
        {cartLine ? (
          <View style={[styles.cartActionBtn, styles.cartStepper]}>
            <TouchableOpacity style={styles.cartStep} onPress={() => changeQuantity(-1)} activeOpacity={0.6} accessibilityLabel="Remove one">
              <Minus size={18} color={COLORS.primary} />
            </TouchableOpacity>
            <Text style={styles.cartActionText}>{cartLine.quantity}</Text>
            <TouchableOpacity style={styles.cartStep} onPress={() => changeQuantity(1)} activeOpacity={0.6} accessibilityLabel="Add one more">
              <Plus size={18} color={COLORS.primary} />
            </TouchableOpacity>
          </View>
        ) : (
          <TouchableOpacity
            style={styles.cartActionBtn}
            onPress={handleAddToCart}
            activeOpacity={0.85}
          >
            <ShoppingBag size={18} color={COLORS.primary} />
            <Text style={styles.cartActionText}>{tText("Add to Cart")}</Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity
          style={styles.buyActionBtn}
          onPress={handleBuyNow}
          activeOpacity={0.85}
        >
          <Text style={styles.buyActionText}>{tText("Buy Now")}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  loadingContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  errorTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: COLORS.text,
    marginBottom: 12,
  },
  backBtn: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
  },
  backBtnText: {
    color: COLORS.textWhite,
    fontWeight: "600",
  },
  navbar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: COLORS.surface,
    paddingTop: Platform.OS === "android" ? (StatusBar.currentHeight || 24) + 6 : 14,
    paddingBottom: 10,
    paddingHorizontal: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    zIndex: 50,
  },
  navIconBtn: {
    width: 38,
    height: 38,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  navRight: {
    flexDirection: "row",
    gap: 8,
  },
  navBadge: {
    position: "absolute",
    top: -2,
    right: -2,
    backgroundColor: COLORS.button,
    borderRadius: RADIUS.full,
    minWidth: 16,
    height: 16,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 3,
  },
  navBadgeText: {
    color: COLORS.textWhite,
    fontSize: 9,
    fontWeight: "700",
  },
  listContent: {
    paddingBottom: 30,
  },
  galleryWrapper: {
    backgroundColor: COLORS.surfaceSecondary,
    position: "relative",
    overflow: "hidden",
  },
  galleryImage: {
    backgroundColor: COLORS.surfaceSecondary,
  },
  galleryCounterBadge: {
    position: "absolute",
    top: 14,
    right: 14,
    backgroundColor: "rgba(8, 38, 79, 0.72)",
    paddingHorizontal: 9,
    paddingVertical: 3.5,
    borderRadius: RADIUS.full,
    zIndex: 10,
  },
  galleryCounterText: {
    color: COLORS.textWhite,
    fontSize: 11,
    fontWeight: "700",
  },
  tapToZoomBadge: {
    position: "absolute",
    bottom: 12,
    right: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "rgba(8, 38, 79, 0.78)",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
    zIndex: 10,
  },
  tapToZoomText: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "600",
  },
  galleryNavBtn: {
    position: "absolute",
    top: "44%",
    width: 34,
    height: 34,
    borderRadius: RADIUS.full,
    backgroundColor: "rgba(8, 38, 79, 0.65)",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 10,
  },
  galleryNavBtnLeft: {
    left: 12,
  },
  galleryNavBtnRight: {
    right: 12,
  },
  dotsRow: {
    position: "absolute",
    bottom: 12,
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    zIndex: 10,
  },
  galleryDot: {
    width: 6,
    height: 6,
    borderRadius: RADIUS.full,
    backgroundColor: "rgba(255, 255, 255, 0.55)",
    marginHorizontal: 3.5,
  },
  activeGalleryDot: {
    width: 18,
    backgroundColor: COLORS.primary,
  },
  detailsCard: {
    backgroundColor: COLORS.surface,
    padding: SPACING.lg,
    borderBottomWidth: 1,
    borderColor: COLORS.border,
    marginBottom: SPACING.md,
  },
  productName: {
    fontSize: 18,
    fontWeight: "700",
    color: COLORS.text,
    lineHeight: 24,
  },
  ratingRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 8,
  },
  ratingBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(245, 158, 11, 0.12)",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: RADIUS.sm,
    marginRight: 6,
  },
  ratingText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#b45309",
    marginLeft: 3,
  },
  rateLink: { fontSize: 13, fontWeight: "500", color: COLORS.primary, marginLeft: 6 },
  rateStars: { flexDirection: "row", marginTop: 10, marginLeft: -6 },
  rateStar: { width: 46, height: 46, alignItems: "center", justifyContent: "center" },
  rateNote: { fontSize: 13, color: COLORS.textSecondary, marginTop: 4 },
  ratingCount: {
    fontSize: 12,
    color: COLORS.textMuted,
  },
  pricingRow: {
    flexDirection: "row",
    alignItems: "baseline",
    marginTop: 12,
  },
  pricePerSqft: {
    fontSize: 24,
    fontWeight: "700",
    color: COLORS.primary,
  },
  unitText: {
    fontSize: 14,
    color: COLORS.textSecondary,
    marginLeft: 2,
  },
  mrpText: {
    fontSize: 14,
    color: COLORS.textMuted,
    textDecorationLine: "line-through",
    marginLeft: 10,
  },
  discountPill: {
    backgroundColor: "#0b7a4b",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.sm,
    marginLeft: 10,
  },
  discountText: {
    color: COLORS.textWhite,
    fontSize: 11,
    fontWeight: "700",
  },
  taxNote: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 6,
  },

  sectionCard: {
    backgroundColor: COLORS.surface,
    marginHorizontal: SPACING.md,
    marginBottom: SPACING.md,
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  sectionHeading: {
    fontSize: 15,
    fontWeight: "700",
    color: COLORS.primary,
    marginBottom: 8,
  },
  variantsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  variantChip: {
    backgroundColor: COLORS.surfaceSecondary,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.sm,
  },
  activeVariantChip: {
    backgroundColor: "rgba(8, 38, 79, 0.08)",
    borderColor: COLORS.primary,
  },
  variantChipText: {
    fontSize: 12,
    fontWeight: "600",
    color: COLORS.text,
  },
  activeVariantChipText: {
    color: COLORS.primary,
    fontWeight: "700",
  },
  variantPriceText: {
    fontSize: 10.5,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  activeVariantPriceText: {
    color: COLORS.primary,
    fontWeight: "600",
  },
  specRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(0,0,0,0.04)",
    gap: 12,
  },
  specKey: {
    fontSize: 12.5,
    color: COLORS.textMuted,
    width: "32%",
    flexShrink: 0,
  },
  specValue: {
    fontSize: 12.5,
    fontWeight: "600",
    color: COLORS.text,
    flex: 1,
    textAlign: "right",
  },
  descriptionText: {
    fontSize: 13,
    color: COLORS.textSecondary,
    lineHeight: 20,
    marginBottom: 4,
  },
  descContainer: {
    gap: 2,
  },
  descHeading: {
    fontSize: 13.5,
    fontWeight: "700",
    color: COLORS.primary,
    marginTop: 8,
    marginBottom: 4,
  },
  descBulletRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 6,
    marginBottom: 3,
  },
  descBulletDot: {
    fontSize: 13,
    color: COLORS.primary,
    lineHeight: 18,
  },
  descBulletText: {
    flex: 1,
    fontSize: 13,
    color: COLORS.textSecondary,
    lineHeight: 19,
  },
  descBold: {
    fontWeight: "700",
    color: COLORS.text,
  },

  // Similar Products Carousel
  similarSection: {
    backgroundColor: COLORS.surface,
    paddingVertical: SPACING.md,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: COLORS.border,
    marginBottom: SPACING.md,
  },
  similarSectionHeader: {
    paddingHorizontal: SPACING.md,
    marginBottom: 10,
  },
  similarSub: {
    fontSize: 11.5,
    color: COLORS.textMuted,
    marginTop: 1,
  },
  similarScrollContent: {
    paddingHorizontal: SPACING.md,
    paddingBottom: 4,
  },

  // Explore Catalog Header (Infinite Scroll)
  exploreCatalogHeader: {
    paddingHorizontal: SPACING.md,
    paddingTop: 12,
    paddingBottom: 8,
  },
  exploreCatalogTitleRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  exploreCatalogTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: COLORS.primary,
  },
  exploreCatalogSubtitle: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  gridCardWrapper: {
    flex: 1,
    padding: 4,
    maxWidth: "50%",
  },
  footerContainer: {
    alignItems: "center",
    justifyContent: "center",
    paddingTop: 16,
  },
  footerLoading: {
    flexDirection: "row",
    alignItems: "center",
  },
  footerLoadingText: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginLeft: 8,
  },
  endOfListText: {
    fontSize: 12,
    color: COLORS.textMuted,
    fontWeight: "600",
    paddingVertical: 8,
  },

  // Sticky Bottom Bar
  cartStepper: { justifyContent: "space-between", paddingHorizontal: 4, paddingVertical: 0 },
  cartStep: { width: 48, height: 46, alignItems: "center", justifyContent: "center" },
  bottomBar: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: COLORS.surface,
    flexDirection: "row",
    paddingHorizontal: SPACING.md,
    paddingTop: 10,
    paddingBottom: Platform.OS === "ios" ? 28 : 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    gap: 10,
    ...SHADOWS.lg,
  },
  cartActionBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: COLORS.surfaceSecondary,
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    paddingVertical: 12,
    borderRadius: RADIUS.md,
    gap: 6,
  },
  cartActionText: {
    fontSize: 14,
    fontWeight: "700",
    color: COLORS.primary,
  },
  buyActionBtn: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: COLORS.button,
    paddingVertical: 12,
    borderRadius: RADIUS.md,
  },
  buyActionText: {
    fontSize: 14,
    fontWeight: "700",
    color: COLORS.textWhite,
  },
  toast: {
    position: "absolute",
    bottom: 80,
    alignSelf: "center",
    backgroundColor: COLORS.primary,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: RADIUS.full,
    gap: 8,
    ...SHADOWS.md,
    zIndex: 999,
  },
  toastText: {
    color: COLORS.textWhite,
    fontWeight: "600",
    fontSize: 13,
  },

  // Reviews Styles
  reviewsHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  writeReviewBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.button,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.sm,
  },
  writeReviewBtnText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "700",
  },
  ratingSummaryRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  ratingScoreCol: {
    alignItems: "center",
    justifyContent: "center",
    width: 90,
  },
  bigScoreText: {
    fontSize: 32,
    fontWeight: "700",
    color: COLORS.primary,
    lineHeight: 36,
  },
  starsRowCompact: {
    flexDirection: "row",
    gap: 2,
    marginVertical: 3,
  },
  ratingOutOfText: {
    fontSize: 10,
    color: COLORS.textMuted,
    fontWeight: "600",
  },
  distributionCol: {
    flex: 1,
    gap: 3,
  },
  distRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  distStarText: {
    fontSize: 10,
    fontWeight: "600",
    color: COLORS.primary,
    width: 18,
  },
  distTrack: {
    flex: 1,
    height: 6,
    backgroundColor: COLORS.border,
    borderRadius: 3,
    overflow: "hidden",
  },
  distFill: {
    height: "100%",
    backgroundColor: COLORS.button,
    borderRadius: 3,
  },
  distCountText: {
    fontSize: 10,
    color: COLORS.textMuted,
    fontWeight: "600",
    width: 20,
    textAlign: "right",
  },
  reviewsListContainer: {
    marginTop: 12,
    gap: 12,
  },
  reviewCardItem: {
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "rgba(0,0,0,0.05)",
    gap: 4,
  },
  reviewTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  reviewerMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  reviewerName: {
    fontSize: 13,
    fontWeight: "700",
    color: COLORS.primary,
  },
  verifiedBadgeMobile: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    backgroundColor: "#ECFDF5",
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
  },
  verifiedBadgeTextMobile: {
    fontSize: 9,
    fontWeight: "600",
    color: "#0b7a4b",
  },
  reviewDateMobile: {
    fontSize: 10,
    color: COLORS.textMuted,
    marginTop: 1,
  },
  ratingBadgeMobile: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    backgroundColor: "#FFFBEB",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "#FDE68A",
  },
  ratingBadgeTextMobile: {
    fontSize: 11,
    fontWeight: "700",
    color: "#92400E",
  },
  reviewTitleMobile: {
    fontSize: 12,
    fontWeight: "700",
    color: COLORS.primary,
    marginTop: 2,
  },
  reviewBodyMobile: {
    fontSize: 12,
    color: COLORS.text,
    lineHeight: 17,
  },
  mediaGalleryMobile: {
    marginTop: 6,
  },
  reviewMediaThumbWrap: {
    width: 60,
    height: 60,
    borderRadius: 8,
    overflow: "hidden",
    marginRight: 6,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: "#0b2447",
  },
  reviewMediaImg: {
    width: "100%",
    height: "100%",
  },
  videoThumbMobile: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  mediaModalOverlay: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: "rgba(0,0,0,0.9)",
    zIndex: 9999,
    justifyContent: "center",
    alignItems: "center",
  },
  mediaModalCloseBtn: {
    position: "absolute",
    top: 50,
    right: 20,
    padding: 8,
    zIndex: 10,
  },
  mediaModalContent: {
    width: "90%",
    height: "70%",
  },
  mediaModalImage: {
    width: "100%",
    height: "100%",
  },
});
