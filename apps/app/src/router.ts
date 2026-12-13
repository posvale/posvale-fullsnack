import { createRouter, createWebHistory, type RouteRecordRaw } from "vue-router";
import SalaView from "./views/SalaView.vue";
import SellView from "./modules/service/presentation/SellView.vue";

// The frontoffice service routes. Sala is the table-service home; a table opens
// its venta screen at /mesa/:code (the connected loop, ticket 04). Ticket 07 adds
// /venta — the SAME SellView serving a non-table sale (a direct sale or a
// recovered held sale), the anchor read from the service session rather than a
// route param. A `counter` terminal boots straight to /venta (App.vue redirects).
// createWebHistory => pretty URLs; the embedded prod server returns index.html
// for unknown paths (SPA fallback), so a hard load resolves here. No auth guard
// while on the mock — the touch app mounts straight in.
const routes: RouteRecordRaw[] = [
  { path: "/", redirect: "/sala" },
  { path: "/sala", name: "sala", component: SalaView },
  { path: "/mesa/:code", name: "mesa", component: SellView, props: true },
  { path: "/venta", name: "venta", component: SellView },
];

export const router = createRouter({
  history: createWebHistory(),
  routes,
});
