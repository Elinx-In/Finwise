import { StrictMode, useEffect } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { isNative } from "./lib/platform";
import "./index.css";

/** Tells the inline watchdog in index.html that React really mounted (so it must not show the failure screen). */
function BootSignal({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    window.__APP_BOOTED__ = true;
  }, []);
  return <>{children}</>;
}

// Offline caching via a service worker is for the browser/PWA build only. Inside the Android app the
// assets are already bundled in the APK, and a service worker would only add stale-cache risk.
if (import.meta.env.PROD && !isNative() && "serviceWorker" in navigator) {
  import("virtual:pwa-register")
    .then(({ registerSW }) => registerSW({ immediate: true }))
    .catch((e) => console.warn("Service worker registration skipped:", e));
}

const container = document.getElementById("root");
if (!container) {
  throw new Error("Root element #root not found");
}

createRoot(container).render(
  <StrictMode>
    <ErrorBoundary>
      <BootSignal>
        <App />
      </BootSignal>
    </ErrorBoundary>
  </StrictMode>,
);
