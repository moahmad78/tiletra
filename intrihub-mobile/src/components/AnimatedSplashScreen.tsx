import React, { useEffect, useRef } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { BikeRide } from "./BikeRide";
import { LC } from "./login-kit";

interface AnimatedSplashScreenProps {
  onAnimationFinish?: () => void;
  isAppReady: boolean;
}

/** Loading screen: the logo, and a delivery bike carrying material down the road. */
export default function AnimatedSplashScreen({ onAnimationFinish, isAppReady }: AnimatedSplashScreenProps) {
  const enter = useRef(new Animated.Value(0)).current;
  const exit = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.timing(enter, {
      toValue: 1,
      duration: 450,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
      isInteraction: false,
    }).start();
  }, [enter]);

  // The app is ready: the bike rides off, then the screen fades away
  useEffect(() => {
    if (!isAppReady) return;
    Animated.timing(exit, {
      toValue: 0,
      delay: 340,
      duration: 240,
      useNativeDriver: true,
      isInteraction: false,
    }).start(() => onAnimationFinish?.());
  }, [isAppReady]); // eslint-disable-line react-hooks/exhaustive-deps -- runs once, when the app becomes ready

  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.screen, { opacity: exit }]}>
      <View style={styles.middle}>
        <Animated.View
          style={{
            opacity: enter,
            transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }],
          }}
        >
          <Image
            source={require("../../assets/intri-web-logo.png")} // eslint-disable-line @typescript-eslint/no-require-imports
            style={styles.logo}
            contentFit="contain"
            alt="IntriHub"
          />
        </Animated.View>
        <View style={styles.ride}>
          <BikeRide leaving={isAppReady} />
        </View>
      </View>

      <Animated.View style={[styles.photo, { opacity: enter }]}>
        <Image
          source={require("../../assets/login-warehouse.webp")} // eslint-disable-line @typescript-eslint/no-require-imports
          style={styles.photoImg}
          contentFit="cover"
          contentPosition={{ left: "58%", bottom: 0 }}
          alt=""
        />
        <LinearGradient colors={[LC.bg, "rgba(243,247,252,0)"]} style={styles.fade} pointerEvents="none" />
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  screen: { zIndex: 9999, elevation: 9999, backgroundColor: LC.bg },
  middle: { flex: 1, alignItems: "center", justifyContent: "center" },
  logo: { width: 230, height: 68 },
  ride: { marginTop: 40 },
  // Same picture and size as at the bottom of the login page
  photo: { width: "100%", height: 280, overflow: "hidden" },
  photoImg: { width: "170%", height: "100%", marginLeft: "-42%" },
  fade: { position: "absolute", left: 0, right: 0, top: 0, height: 100 },
});
