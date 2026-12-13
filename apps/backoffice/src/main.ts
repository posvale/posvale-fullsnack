import { createApp } from "vue";
import ui from "@nuxt/ui/vue-plugin";
import { VueQueryPlugin, QueryClient } from "@tanstack/vue-query";
import { router } from "./router";
import App from "./App.vue";
// @repo/ui/tokens.css FIRST — it carries the base reset + the shape/effect
// tokens (--radius/--shadow/--tap) the backoffice still shares with the
// frontoffice. nuxt-ui.css comes AFTER so its template palette (--ui-*) and the
// brand→--ui-* shim override tokens.css's now-superseded herb-green brand colors
// at equal specificity (wayfinder shell-swap #9).
import "@repo/ui/tokens.css";
import "./assets/nuxt-ui.css";
// Remix Icon — the PocketBase-style iconography the «Colecciones» schema editor
// uses (crud/schema/editor). Self-hosted via the npm package (offline-safe);
// replaces the prototype's throwaway CDN @import.
import "remixicon/fonts/remixicon.css";

// One QueryClient for the whole SPA. The catalog list (and, later, the copilot's
// agent-write → live-list reflect, ticket 04) render off this cache; a write
// re-renders the grid by invalidating its query key rather than mutating a local
// snapshot. Domain errors are neverthrow values the queryFn throws — retrying them
// is pointless, and a mock backend never has a stale-window to refetch on focus.
const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: false, refetchOnWindowFocus: false },
  },
});

createApp(App)
  .use(router)
  .use(ui)
  .use(VueQueryPlugin, { queryClient })
  .mount("#app");
