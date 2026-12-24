import React, { useEffect, useMemo, useRef, useState } from "react";
import { Modal, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQuery } from "@tanstack/react-query";
import { Maximize2, X } from "lucide-react-native";
import { getDeliveryLocation } from "../api/orders";
import { COLORS, RADIUS, SPACING } from "../constants/theme";
import { HtmlFrame, HtmlFrameHandle } from "./HtmlFrame";
import { useTranslation } from "../store/i18nStore";
import { MapPoint, orderMapHtml } from "../utils/orderMapHtml";

interface MapViewProps {
  shop: MapPoint | null;
  home: MapPoint | null;
  driver: MapPoint | null;
  controls: boolean;
}

/** The map page itself. The truck moves by message, so the map never reloads while it is open. */
const MapFrame: React.FC<MapViewProps> = ({ shop, home, driver, controls }) => {
  const page = useRef<HtmlFrameHandle>(null);
  const html = useMemo(
    () => orderMapHtml(shop, home, controls),
    [shop?.lat, shop?.lng, home?.lat, home?.lng, controls]
  );

  const sendDriver = () => page.current?.injectJavaScript(`window.setDriver && window.setDriver(${JSON.stringify(driver)});true;`);
  useEffect(sendDriver, [driver?.lat, driver?.lng]);

  return (
    <HtmlFrame
      ref={page}
      html={html}
      // The map pictures are only served to pages that say where they come from.
      baseUrl="https://intrihub.com/"
      applicationNameForUserAgent="IntriHub"
      originWhitelist={["*"]}
      setSupportMultipleWindows={false}
      onLoadEnd={sendDriver}
      style={styles.web}
    />
  );
};

interface OrderMapProps {
  orderId: string;
  /** The place saved with the order; without it the map has no home pin. */
  home: MapPoint | null;
  onTheWay: boolean;
}

/** Shop, address and, once a driver shares it, the truck. Shows nothing when no place is known. */
export const OrderMap: React.FC<OrderMapProps> = ({ orderId, home, onTheWay }) => {
  const { tText } = useTranslation();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);

  const { data } = useQuery({
    queryKey: ["mobile-order-map", orderId],
    queryFn: () => getDeliveryLocation(orderId),
    refetchInterval: onTheWay ? 15000 : false,
  });

  const shop = data?.shop ?? null;
  const driver = onTheWay ? data?.driver ?? null : null;
  if (!shop && !home) return null;

  const title = tText(onTheWay ? "On the way to you" : "Getting your order ready");
  const heading = (
    <View style={styles.words}>
      <Text style={styles.title}>{title}</Text>
      {driver ? <Text style={styles.live}>{tText("Live location")}</Text> : null}
    </View>
  );

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        {heading}
        <TouchableOpacity style={styles.fullBtn} onPress={() => setOpen(true)} activeOpacity={0.8}>
          <Maximize2 size={14} color={COLORS.primary} />
          <Text style={styles.fullText}>{tText("Full screen")}</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.small}>
        <MapFrame shop={shop} home={home} driver={driver} controls={false} />
        {/* The page keeps scrolling over the small map; a tap opens the big one */}
        <TouchableOpacity
          style={StyleSheet.absoluteFill}
          activeOpacity={1}
          onPress={() => setOpen(true)}
          accessibilityLabel={tText("Full screen")}
        />
      </View>

      <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)}>
        <View style={[styles.modal, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
          <View style={styles.modalHead}>
            {heading}
            <TouchableOpacity style={styles.close} onPress={() => setOpen(false)} accessibilityLabel={tText("Close")}>
              <X size={20} color={COLORS.primary} />
            </TouchableOpacity>
          </View>
          <View style={{ flex: 1 }}>
            <MapFrame shop={shop} home={home} driver={driver} controls />
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  card: { backgroundColor: COLORS.surface, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, marginHorizontal: SPACING.lg, marginTop: SPACING.md, overflow: "hidden" },
  head: { flexDirection: "row", alignItems: "center", gap: 10, padding: 14 },
  words: { flex: 1, minWidth: 0 },
  title: { fontSize: 16, fontWeight: "600", color: COLORS.primary },
  live: { fontSize: 12, color: COLORS.accentGreen, marginTop: 2 },
  fullBtn: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 38, paddingHorizontal: 12, borderRadius: RADIUS.md, backgroundColor: COLORS.surfaceSecondary },
  fullText: { fontSize: 13, fontWeight: "500", color: COLORS.primary },
  small: { height: 210, backgroundColor: COLORS.surfaceSecondary },
  web: { flex: 1, backgroundColor: COLORS.surfaceSecondary },
  modal: { flex: 1, backgroundColor: COLORS.surface },
  modalHead: { flexDirection: "row", alignItems: "center", padding: 14 },
  close: { width: 42, height: 42, borderRadius: RADIUS.full, alignItems: "center", justifyContent: "center", backgroundColor: COLORS.surfaceSecondary },
});
