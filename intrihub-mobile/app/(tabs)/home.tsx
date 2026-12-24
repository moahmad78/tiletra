import { useState, useCallback, useMemo } from "react";
import {
  View,
  Text,
  StyleSheet,
  RefreshControl,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  useWindowDimensions,
  BackHandler,
  Alert,
  Platform,
  LayoutAnimation,
} from "react-native";
import { useQuery, useInfiniteQuery } from "@tanstack/react-query";
import { useRouter, useFocusEffect } from "expo-router";
import { ArrowRight, CheckCircle2, ChevronDown, ChevronUp } from "lucide-react-native";
import { Header } from "../../src/components/Header";
import { BannerCarousel } from "../../src/components/BannerCarousel";
import { CategoryGrid } from "../../src/components/CategoryGrid";
import { ProductCard } from "../../src/components/ProductCard";
import { TrendingRow } from "../../src/components/TrendingRow";
import { AddressModal } from "../../src/components/AddressModal";
import { discountOf } from "../../src/utils/unitPrice";
import { getCategories, getProducts } from "../../src/api/products";
import { COLORS, SPACING, RADIUS } from "../../src/constants/theme";
import { Product, Category } from "../../src/types";
import { useTranslation } from "../../src/store/i18nStore";

export default function HomeScreen() {
  const router = useRouter();
  const { t, isRTL } = useTranslation();
  const { width: windowWidth } = useWindowDimensions();
  const numColumns = windowWidth >= 900 ? 4 : windowWidth >= 600 ? 3 : 2;
  const [addressModalVisible, setAddressModalVisible] = useState(false);
  const [categoriesExpanded, setCategoriesExpanded] = useState(false);

  // Hardware Back Button Exit Confirmation on Android - Only active when Home screen is focused
  useFocusEffect(
    useCallback(() => {
      if (Platform.OS !== "android") return;

      const onBackPress = () => {
        // If there is any previous screen in the stack history, go back normally
        if (router.canGoBack()) {
          router.back();
          return true;
        }

        // Only on the root Home screen (last step) ask before closing/exiting the app
        Alert.alert(
          t("common.exitTitle") || "Exit IntriHub?",
          t("common.exitConfirm") || "Are you sure you want to close the IntriHub app?",
          [
            { text: t("common.stay") || "Stay", style: "cancel" },
            {
              text: t("common.exit") || "Exit",
              style: "destructive",
              onPress: () => BackHandler.exitApp(),
            },
          ]
        );
        return true;
      };

      const backHandler = BackHandler.addEventListener("hardwareBackPress", onBackPress);
      return () => backHandler.remove();
    }, [router, t])
  );

  // 1. Fetch Categories & Banners
  const {
    data: catData,
    isLoading: catLoading,
    refetch: refetchCategories,
  } = useQuery({
    queryKey: ["mobile-categories"],
    queryFn: getCategories,
  });

  // 2. All products. Big pages: with small ones the server repeats some items and leaves others out.
  const {
    data: allProductsData,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading: allProductsLoading,
    refetch: refetchAllProducts,
  } = useInfiniteQuery({
    queryKey: ["mobile-all-products-infinite"],
    queryFn: ({ pageParam = 1 }) => getProducts({ page: pageParam, limit: 250 }),
    initialPageParam: 1,
    getNextPageParam: (lastPage) => {
      if (lastPage.pagination?.hasMore) {
        return lastPage.pagination.page + 1;
      }
      return undefined;
    },
  });

  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([refetchCategories(), refetchAllProducts()]);
    setRefreshing(false);
  };

  // Home order: one category from each main line first, then the ones that have items, then the rest.
  const sortedCategories = useMemo(() => {
    const itemsIn = (c: Category) => Number((c as any)._count?.products ?? 0);
    const byItems = [...(catData?.categories || [])].sort((a, b) => itemsIn(b) - itemsIn(a));

    // Two categories can share a name ("Tiles & Flooring"): show it once, the one with more items.
    const seen = new Set<string>();
    const unique = byItems.filter((c) => {
      const key = (c.name || "").trim().toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    const mainLines = [/electric|wire/, /hardware/, /plywood/, /paint/, /tile/, /ceiling/];
    const first = mainLines
      .map((line) => unique.find((c) => line.test(`${c.slug} ${c.name}`.toLowerCase())))
      .filter((c): c is Category => Boolean(c));

    return [...first, ...unique.filter((c) => !first.includes(c))];
  }, [catData?.categories]);

  const categories = sortedCategories;
  const banners = catData?.banners || [];
  const allProducts = useMemo(() => {
    const seen = new Set<string>();
    return (allProductsData?.pages || [])
      .flatMap((page) => page.products)
      .filter((p) => !seen.has(p.id) && Boolean(seen.add(p.id)));
  }, [allProductsData?.pages]);

  // Trending row: only items with more than 40% off, biggest discount first
  const trendingProducts = useMemo(
    () =>
      allProducts
        .filter((p) => p.inStock !== false && discountOf(p) > 40)
        .sort((x, y) => discountOf(y) - discountOf(x))
        .slice(0, 20),
    [allProducts]
  );

  const handleEndReached = () => {
    if (hasNextPage && !isFetchingNextPage) {
      fetchNextPage();
    }
  };

  const renderHeader = () => (
    <View>
      {/* Banner Carousel with auto-rotation */}
      <BannerCarousel banners={banners} />

      {/* Categories Section with animated expand/collapse */}
      <View style={styles.sectionHeader}>
        <View style={{ flex: 1, marginRight: 12 }}>
          <Text style={styles.sectionTitle} numberOfLines={1}>{t("home.shopByCategory") || "Shop by Category"}</Text>
        </View>
        <TouchableOpacity
          style={styles.viewAllBtn}
          onPress={() => {
            LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
            setCategoriesExpanded((prev) => !prev);
          }}
          activeOpacity={0.8}
        >
          <Text style={styles.viewAllText}>
            {categoriesExpanded ? (t("common.showLess") || "Show Less") : (t("common.viewAll") || "View All")}
          </Text>
          {categoriesExpanded ? (
            <ChevronUp size={15} color={COLORS.primary} />
          ) : (
            <ChevronDown size={15} color={COLORS.primary} />
          )}
        </TouchableOpacity>
      </View>

      {catLoading ? (
        <ActivityIndicator color={COLORS.primary} style={{ marginVertical: 20 }} />
      ) : (
        <CategoryGrid
          categories={categories}
          mode="grid"
          isExpanded={categoriesExpanded}
          onToggleExpand={() => {
            LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
            setCategoriesExpanded((prev) => !prev);
          }}
          collapsedCount={8}
        />
      )}

      {/* Items with more than 40% off */}
      {trendingProducts.length > 0 && (
        <TrendingRow title={t("home.trendingThisWeek") || "Trending This Week"} products={trendingProducts} />
      )}

      {/* Infinite Product Catalog Section Title */}
      <View style={styles.sectionHeader}>
        <View>
          <Text style={styles.sectionTitle}>{t("home.allMaterialsSupplies") || "All Materials & Supplies"}</Text>
        </View>
      </View>
    </View>
  );

  const renderFooter = () => {
    if (isFetchingNextPage) {
      return (
        <View style={styles.footerLoader}>
          <ActivityIndicator size="small" color={COLORS.primary} />
          <Text style={styles.loadingMoreText}>{t("home.loadingMoreProducts") || "Loading more products..."}</Text>
        </View>
      );
    }

    if (!hasNextPage && allProducts.length > 0) {
      return (
        <View style={styles.endOfListContainer}>
          <CheckCircle2 size={16} color={COLORS.accentGreen} />
          <Text style={styles.endOfListText}>{t("home.endOfListProducts") || "You've seen all available products!"}</Text>
        </View>
      );
    }

    return <View style={styles.footerSpacing} />;
  };

  return (
    <View style={styles.container}>
      <Header
        onSearchPress={() =>
          router.push({
            pathname: "/(tabs)/categories",
            params: { autoFocus: Date.now().toString() },
          } as any)
        }
        onAddressPress={() => setAddressModalVisible(true)}
      />

      <FlatList
        key={`home-products-grid-${numColumns}`}
        data={allProducts}
        keyExtractor={(item: Product) => item.id}
        numColumns={numColumns}
        columnWrapperStyle={{ paddingHorizontal: 12 }}
        renderItem={({ item }: { item: Product }) => (
          <View style={[styles.gridCardWrapper, { width: `${100 / numColumns}%` }]}>
            <ProductCard product={item} />
          </View>
        )}
        ListHeaderComponent={renderHeader}
        ListFooterComponent={renderFooter}
        onEndReached={handleEndReached}
        onEndReachedThreshold={1.5}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[COLORS.primary]}
          />
        }
      />

      {/* Address Selection Modal */}
      <AddressModal
        visible={addressModalVisible}
        onClose={() => setAddressModalVisible(false)}
        onSelectAddress={() => {}}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  listContent: {
    paddingBottom: SPACING.xl,
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
    paddingHorizontal: SPACING.lg,
    marginTop: SPACING.md,
    marginBottom: SPACING.sm,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: "600",
    color: COLORS.primary,
  },
  viewAllBtn: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 2,
  },
  viewAllText: {
    fontSize: 13,
    fontWeight: "500",
    color: COLORS.textSecondary,
    marginRight: 3,
  },

  gridCardWrapper: {
    width: "50%",
    paddingHorizontal: 0,
  },
  footerLoader: {
    paddingVertical: SPACING.xl,
    alignItems: "center",
    justifyContent: "center",
  },
  loadingMoreText: {
    fontSize: 12,
    fontWeight: "600",
    color: COLORS.textSecondary,
    marginTop: 8,
  },
  endOfListContainer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: SPACING.xl,
  },
  endOfListText: {
    fontSize: 12,
    fontWeight: "600",
    color: COLORS.textMuted,
    marginLeft: 6,
  },
  footerSpacing: {
    height: 30,
  },
});

