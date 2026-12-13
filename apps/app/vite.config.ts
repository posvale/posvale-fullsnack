import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import ui from "@nuxt/ui/vite";

// The SPA is served at the origin root — embedded in the Go/PocketBase binary
// (wayfinder #4). base '/' (absolute asset URLs) is therefore correct and keeps
// resolving under deep-route SPA fallback. The build pipeline (#6) will sync
// this app's dist into apps/server/web/dist before `go build`.
// The PocketBase server's fixed dev address. In production the Go binary serves
// this SPA at its own origin, so the app calls `/api` same-origin; in dev Vite
// serves the SPA (with HMR) on its own origin and must forward the API,
// SSE realtime, and admin UI to `pocketbase serve` (wayfinder #10). Keep this in
// sync with tooling/scripts/dev.mjs, which starts the server on the same port.
const PB_DEV_URL = "http://127.0.0.1:8090";

export default defineConfig({
  // @nuxt/ui/vite wires Tailwind v4, auto-imports U* components and Nuxt UI
  // composables — no Nuxt runtime (design-system ticket 01).
  //
  // icon.clientBundle.scan bundles Iconify icons OFFLINE (design-system ticket
  // 04): src is scanned for `i-<collection>-*` usages and their SVGs inlined from
  // the installed @iconify-json/* collections (ri, lucide) — no runtime Iconify
  // API fetch. A scanned icon whose collection isn't installed FAILS the build.
  plugins: [vue(), ui({ icon: { clientBundle: { scan: true } } })],
  base: "/",
  // @repo/ui ships raw .vue source; let plugin-vue compile it instead of the
  // dev dep-optimizer trying (and failing) to prebundle it.
  optimizeDeps: { exclude: ["@repo/ui"] },
  build: { outDir: "dist" },
  server: {
    port: 5173,
    strictPort: true,
    // Same paths the embedded prod server owns, so app code is origin-agnostic:
    //  - /api/*        PocketBase REST + auth
    //  - /api/realtime SSE stream (EventSource) — proxied verbatim, no buffering
    //  - /_/*          PocketBase admin UI
    proxy: {
      "/api": { target: PB_DEV_URL, changeOrigin: true },
      "/_": { target: PB_DEV_URL, changeOrigin: true },
    },
  },
});
