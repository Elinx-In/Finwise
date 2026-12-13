/** Build-time configuration. VITE_API_BASE_URL is baked into the APK (e.g. the ngrok HTTPS address). */
export const ENV = {
  apiBaseUrl: (import.meta.env.VITE_API_BASE_URL || "").trim().replace(/\/+$/, ""),
} as const;
