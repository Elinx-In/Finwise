import type { CapacitorConfig } from "@capacitor/cli";

/**
 * Android app shell. The built web bundle (dist/) is copied INTO the APK and served by the WebView from
 * https://localhost — so it works offline and never depends on a web server (the cause of the original white screen).
 *
 * Change appId BEFORE your first Play Store upload and use the same value for the Android OAuth client
 * (package name) in Google Cloud Console.
 */
const config: CapacitorConfig = {
  appId: "com.finwise.expensetracker",
  appName: "FinWise",
  webDir: "dist",
  backgroundColor: "#0f172a",
  server: {
    androidScheme: "https",
    cleartext: false,
  },
  android: {
    allowMixedContent: false,
    webContentsDebuggingEnabled: false,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 0,
      launchAutoHide: true,
      backgroundColor: "#0f172a",
      androidScaleType: "CENTER_CROP",
      showSpinner: false,
    },
    StatusBar: {
      style: "DARK",
      backgroundColor: "#0f172a",
      overlaysWebView: false,
    },
  },
};

export default config;
