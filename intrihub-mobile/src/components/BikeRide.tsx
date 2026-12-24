import React, { useEffect, useRef } from "react";
import { Animated, Easing, StyleSheet, useWindowDimensions, View } from "react-native";
import { SvgXml } from "react-native-svg";
import { LC } from "./login-kit";
import { BIKE, BIKE_SVG, WHEEL_SVG } from "../utils/bikeArt";

const DASH = 36;
const still = { useNativeDriver: true, isInteraction: false } as const;

/** The delivery bike rides in, keeps riding while the app loads, and rides off once `leaving`. */
export const BikeRide: React.FC<{ leaving: boolean }> = ({ leaving }) => {
  const { width } = useWindowDimensions();
  const middle = (width - BIKE.width) / 2;
  const x = useRef(new Animated.Value(-BIKE.width - 20)).current;
  const turn = useRef(new Animated.Value(0)).current;
  const bounce = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loops = [
      Animated.loop(Animated.timing(turn, { toValue: 1, duration: 420, easing: Easing.linear, ...still })),
      Animated.loop(
        Animated.sequence([
          Animated.timing(bounce, { toValue: 1, duration: 170, easing: Easing.inOut(Easing.quad), ...still }),
          Animated.timing(bounce, { toValue: 0, duration: 170, easing: Easing.inOut(Easing.quad), ...still }),
        ])
      ),
    ];
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [turn, bounce]);

  useEffect(() => {
    Animated.timing(x, {
      toValue: leaving ? width + 20 : middle,
      duration: leaving ? 420 : 950,
      easing: leaving ? Easing.in(Easing.quad) : Easing.out(Easing.cubic),
      ...still,
    }).start();
  }, [leaving, width, middle, x]);

  const spin = turn.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] });
  const road = turn.interpolate({ inputRange: [0, 1], outputRange: [0, -DASH * 2] });

  return (
    <View style={[styles.lane, { width }]}>
      <View style={styles.road} />
      <Animated.View style={[styles.dashes, { transform: [{ translateX: road }] }]}>
        {Array.from({ length: Math.ceil(width / DASH) + 3 }, (_, i) => (
          <View key={i} style={styles.dash} />
        ))}
      </Animated.View>
      <Animated.View style={[styles.bike, { transform: [{ translateX: x }] }]}>
        {BIKE.wheelX.map((left) => (
          <Animated.View key={left} style={[styles.wheel, { left, transform: [{ rotate: spin }] }]}>
            <SvgXml xml={WHEEL_SVG} width={BIKE.wheel} height={BIKE.wheel} />
          </Animated.View>
        ))}
        <Animated.View style={{ transform: [{ translateY: bounce.interpolate({ inputRange: [0, 1], outputRange: [0, -1.2] }) }] }}>
          <SvgXml xml={BIKE_SVG} width={BIKE.width} height={BIKE.height} />
        </Animated.View>
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  lane: { height: BIKE.height + 14, overflow: "hidden" },
  road: { position: "absolute", left: 0, right: 0, top: BIKE.height - 2, height: 2, backgroundColor: LC.field },
  dashes: { position: "absolute", left: 0, top: BIKE.height + 7, flexDirection: "row" },
  dash: { width: DASH / 2, marginRight: DASH / 2, height: 3, borderRadius: 2, backgroundColor: LC.field },
  bike: { position: "absolute", left: 0, top: 0, width: BIKE.width, height: BIKE.height },
  wheel: { position: "absolute", top: BIKE.wheelY, width: BIKE.wheel, height: BIKE.wheel },
});
