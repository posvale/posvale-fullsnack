import { createApp } from "vue";
import "@repo/ui/tokens.css";
import ui from "@nuxt/ui/vue-plugin";
import { router } from "./router";
import App from "./App.vue";
// Nuxt UI v4 + Tailwind (design-system ticket 01). Brand re-theme = ticket 02.
import "./assets/nuxt-ui.css";

// The frontoffice runs UI-first on the in-memory mock (mock = DI swap), so there
// is no auth boot to await — the touch app mounts straight into the Sala. Real
// auth returns with the backend, behind the same lib/auth.ts kept dormant.
// Nuxt UI v4 is registered (`.use(ui)`) so U* components are available app-wide;
// the touch screens migrate onto them in a later effort.
createApp(App).use(router).use(ui).mount("#app");
