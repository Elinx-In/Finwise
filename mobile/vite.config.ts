import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

/**
 * Build modes
 *  - `vite build`                 → installable web/PWA build (service worker enabled)
 *  - `vite build --mode native`   → bundle that is embedded in the Android APK by Capacitor
 *
 * IMPORTANT (this was the cause of the "white screen" in the APK):
 * the original config emitted ABSOLUTE asset URLs (`/assets/index-xxxx.js`).
 * When the bundle is opened from anywhere other than the web root (a file:// WebView,
 * a wrapper APK, a sub-path host) those URLs 404, React never mounts, and the user sees
 * an empty white page. `base: './'` makes every asset URL relative so the bundle works
 * wherever it is hosted. Capacitor additionally serves it from https://localhost.
 */
export default defineConfig(({ mode }) => {
  const isNative = mode === 'native';

  return {
    base: './',
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        // A service worker inside the Android WebView only adds stale-cache risk: the
        // assets are already bundled in the APK. Keep it for the web/PWA build only.
        disable: isNative,
        registerType: 'autoUpdate',
        injectRegister: false, // registered manually in src/main.tsx (web only)
        includeAssets: ['favicon.ico', 'apple-touch-icon.png', 'icon.svg', 'icon-maskable.svg'],
        manifest: {
          id: './',
          name: 'FinWise Expense Tracker',
          short_name: 'FinWise',
          description: 'Track personal, family and group expenses with optional splits, budgets and Google Sheets sync.',
          theme_color: '#0f172a',
          background_color: '#0f172a',
          display: 'standalone',
          orientation: 'portrait-primary',
          start_url: './',
          scope: './',
          icons: [
            { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
            { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
            { src: 'pwa-maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
          shortcuts: [
            {
              name: 'Scan Receipt',
              short_name: 'Scan',
              description: 'Scan a physical receipt with the camera',
              url: './?action=scan',
              icons: [{ src: 'pwa-192x192.png', sizes: '192x192' }],
            },
            {
              name: 'Add Expense',
              short_name: 'Add',
              description: 'Quickly log a new transaction',
              url: './?action=add',
              icons: [{ src: 'pwa-192x192.png', sizes: '192x192' }],
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          navigateFallback: 'index.html',
          // Never let the SW answer API or Google calls with the app shell.
          navigateFallbackDenylist: [/^\/api\//],
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
          ],
        },
        devOptions: { enabled: false },
      }),
    ],
    resolve: {
      alias: { '@': path.resolve(process.cwd(), '.') },
    },
    build: {
      target: 'es2020', // Android System WebView (Chromium 80+) safe
      sourcemap: false,
      chunkSizeWarningLimit: 800,
      rollupOptions: {
        output: {
          // Charts are the heaviest dependency; keep them in their own chunk.
          manualChunks(id: string) {
            if (id.includes('node_modules/recharts') || /node_modules\/(d3-|victory-vendor|internmap)/.test(id)) {
              return 'charts';
            }
            return undefined;
          },
        },
      },
    },
  };
});
