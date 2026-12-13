import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import ui from "@nuxt/ui/vite";
import { anthropicRelayPlugin } from "./dev-relay";

// The backoffice admin SPA. Served under /backoffice/ in production (the Go
// binary mounts it there alongside the touch app at /); base must match so
// asset URLs and the SPA fallback resolve under that prefix (plan: "Turning one
// embedded SPA into two").
//
// UI-first, mock-data stage: there is NO backend yet — screens run on an
// in-memory typed mock layer, so this dev server needs no PocketBase proxy.
// It runs on its own port so it can sit alongside apps/app's dev server.
export default defineConfig({
  // @nuxt/ui/vite wires Tailwind v4 (@tailwindcss/vite), auto-imports the U*
  // components (unplugin-vue-components) and the Nuxt UI composables — so the
  // .vue files use <UButton> etc. with no explicit import. It runs as a plain
  // Vite plugin; no Nuxt runtime is involved (design-system ticket 01).
  //
  // icon.clientBundle.scan bundles Iconify icons OFFLINE (design-system ticket
  // 04): it scans src for `i-<collection>-*` usages and inlines their SVGs from
  // the installed @iconify-json/* collections (ri = Remix, lucide = Nuxt UI's own
  // defaults) — no runtime fetch to the Iconify API. As screens migrate to
  // <UIcon name="i-ri-*">, they're bundled automatically. A scanned icon whose
  // collection isn't installed FAILS the build (guardrail); install its
  // @iconify-json/* package. See assets/icon-consolidation.md.
  // `ui.colors` seeds the template-default palette (wayfinder shell-swap #9):
  // primary→green, neutral→zinc — the stock dashboard-vue look, replacing the
  // retired herb-green brand. The semantic --ui-* surfaces are bound to these
  // ramps in assets/nuxt-ui.css (§A); the 24 scoped-CSS screens reskin off the
  // brand→--ui-* shim (§B) with no per-file edits.
  plugins: [
    vue(),
    ui({
      ui: { colors: { primary: "teal", neutral: "zinc" } },
      icon: { clientBundle: { scan: true } },
    }),
    // The dev-local key-wall relay (ticket 02): holds ANTHROPIC_API_KEY server-
    // side and streams /v1/messages through so the copilot loop runs live without
    // the key ever entering the client bundle. Dev-only (apply:'serve').
    anthropicRelayPlugin(),
  ],
  base: "/backoffice/",
  // @repo/ui ships raw .vue source; let plugin-vue compile it instead of the
  // dep-optimizer trying to prebundle it.
  optimizeDeps: { exclude: ["@repo/ui"] },
  build: { outDir: "dist" },
  server: { port: 5174, strictPort: true },
});
