import { NativeModules, Alert } from "react-native";

let cachedRazorpayCheckout: any = null;

/**
 * Safely detect whether the native Razorpay binary module is registered
 * in the current runtime (avoids NativeEventEmitter null invariant crash in Expo Go).
 */
const isRazorpayNativeAvailable = (): boolean => {
  try {
    if (
      NativeModules.RNRazorpayCheckout ||
      NativeModules.RNRazorpay ||
      NativeModules.RazorpayEventEmitter
    ) {
      return true;
    }
    // Check TurboModuleRegistry if New Architecture is active
    const tm = (globalThis as any)?.TurboModuleRegistry?.get?.("RNRazorpayCheckout");
    if (tm != null) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
};

const getRazorpayInstance = () => {
  if (cachedRazorpayCheckout) return cachedRazorpayCheckout;

  if (!isRazorpayNativeAvailable()) {
    return null;
  }

  try {
    const pkg = require("react-native-razorpay");
    cachedRazorpayCheckout = pkg?.default || pkg;
    return cachedRazorpayCheckout;
  } catch (err) {
    console.warn("[Razorpay] Failed to load native razorpay package:", err);
    return null;
  }
};

export const openRazorpay = async (options: any): Promise<any> => {
  const Razorpay = getRazorpayInstance();

  if (Razorpay && typeof Razorpay.open === "function") {
    return await Razorpay.open(options);
  }

  Alert.alert(
    "Expo Go Notice",
    "Razorpay native payments require a Development Build or Standalone APK/IPA because custom native modules are not bundled in standard Expo Go.\n\nTo test orders in Expo Go, please select Cash on Delivery (COD)."
  );
  throw new Error("Razorpay native checkout is not available in Expo Go.");
};
