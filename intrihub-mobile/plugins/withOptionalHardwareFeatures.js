/**
 * Marks hardware features as optional in the generated AndroidManifest.
 *
 * EAS cloud builds run prebuild (android/ is gitignored), so the manual
 * <uses-feature required="false"> lines in android/ are lost. Without them,
 * the CAMERA / RECORD_AUDIO / LOCATION permissions imply the hardware is
 * required and Play drops devices without it (Chromebooks, scanners, cars).
 */
const { withAndroidManifest } = require("expo/config-plugins");

const FEATURES = [
  "android.hardware.camera",
  "android.hardware.camera.autofocus",
  "android.hardware.camera.front",
  "android.hardware.microphone",
  "android.hardware.telephony",
  "android.hardware.location",
  "android.hardware.location.gps",
  "android.hardware.location.network",
  "android.hardware.wifi",
  "android.hardware.touchscreen",
];

module.exports = function withOptionalHardwareFeatures(config) {
  return withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest;
    const list = manifest["uses-feature"] || [];
    for (const name of FEATURES) {
      const found = list.find((f) => f.$ && f.$["android:name"] === name);
      if (found) found.$["android:required"] = "false";
      else list.push({ $: { "android:name": name, "android:required": "false" } });
    }
    manifest["uses-feature"] = list;
    return cfg;
  });
};
