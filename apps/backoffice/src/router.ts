import { createRouter, createWebHistory, type RouteRecordRaw } from "vue-router";
import { NAV } from "./lib/nav";
import Placeholder from "./views/Placeholder.vue";
import ProductsList from "./modules/products/presentation/ProductsList.vue";
import ProductSheet from "./modules/products/presentation/ProductSheet.vue";
import Designer from "./modules/floor/presentation/Designer.vue";
import Tarifas from "./modules/tariffs/presentation/Tarifas.vue";
import CrudScreen from "./crud/CrudScreen.vue";
import AgentsList from "./modules/agents/presentation/AgentsList.vue";
import FlowEditor from "./modules/agents/presentation/FlowEditor.vue";
import ProposalInbox from "./modules/agents/presentation/ProposalInbox.vue";
// The unified settings takeover (map #33, #35) merges the old System + User
// surfaces into one grouped surface. The Pantallas/Colecciones editors no longer
// embed in settings — `EditorHost` hosts them in an interim takeover until #36
// gives them their sidebar home.
import Settings from "./shell/settings/Settings.vue";
import EditorHost from "./shell/settings/EditorHost.vue";
import { BINDING_PATHS } from "./crud/bindings";

// Breadcrumb context carried on each route, read by the shell's topbar.
declare module "vue-router" {
  interface RouteMeta {
    group: string;
    title: string;
    // Takeover routes (the settings surfaces) render OUTSIDE the sidebar shell:
    // App.vue swaps AdminShell for a bare RouterView when this is set, so the
    // surface owns the whole viewport (wayfinder #29).
    takeover?: boolean;
  }
}

// One route per nav entry, derived from the same NAV table the sidebar renders.
// Productos (ticket 03) and Sala → floor designer (ticket 05) are the bespoke
// screens; the `auto` config screens (ticket 06 — categorías, modificadores)
// render the one generic CrudScreen, which resolves its descriptor from the route
// path. Turnos/Ventas stay placeholders — transactional, a later effort.
const REAL_SCREENS: Record<string, RouteRecordRaw["component"]> = {
  "/productos": ProductsList,
  "/tarifas": Tarifas,
  "/sala": Designer,
  "/agentes": AgentsList,
  "/propuestas": ProposalInbox,
  ...Object.fromEntries(BINDING_PATHS.map((path) => [path, CrudScreen])),
};
// One route per leaf nav item — but SKIP the footer «Sistema» group (the
// Pantallas/Colecciones editors): those are full-window takeovers, hand-routed
// with EditorHost + `takeover` meta in `settingsRoutes` below. Minting a plain
// in-shell route here would shadow them (navRoutes is spread first).
const navRoutes: RouteRecordRaw[] = NAV.filter((group) => group.placement !== "footer").flatMap(
  (group) =>
    group.items
      .filter((item): item is typeof item & { to: string } => item.to != null)
      .map((item) => ({
        path: item.to,
        name: item.to.slice(1),
        component: REAL_SCREENS[item.to] ?? Placeholder,
        meta: { group: group.title, title: item.label },
      })),
);

// The unified settings takeover (wayfinder map #33, #35). `takeover` meta tells
// App.vue to render it outside the sidebar shell. ONE surface: `/ajustes/:section`
// (deep-linkable + ⌘K-reachable), landing on «Perfil». The Pantallas/Colecciones
// editors live outside settings in `EditorHost` — their own full-window takeover,
// reached from the sidebar footer «Sistema» group (map #33, #36).
//
// All entry points now target the unified URLs (#36 rewired the user menu, ⌘K
// palette, and RestaurantMenu). The legacy-URL redirects below are retained only
// as deep-link/bookmark safety — the old split surfaces (`/ajustes/sistema/*`,
// `/ajustes/usuario/*`) and the ex-sidebar device paths still land somewhere sane.

// Old «Ajustes del sistema» section keys → their home on the unified surface.
const LEGACY_SYSTEM: Record<string, string> = {
  restaurante: "/ajustes/datos",
  impuestos: "/ajustes/impuestos",
  horarios: "/ajustes/horarios",
  catalogos: "/ajustes/datos", // «Catálogos» link-out dropped — land on Datos.
  sistema: "/ajustes/numeracion",
  pantallas: "/pantallas",
  colecciones: "/colecciones",
};

const settingsRoutes: RouteRecordRaw[] = [
  { path: "/ajustes", redirect: "/ajustes/perfil" },
  {
    path: "/ajustes/:section",
    name: "ajustes",
    component: Settings,
    meta: { group: "Ajustes", title: "Ajustes", takeover: true },
  },
  // The authoring editors, hosted outside settings (interim home; #36 re-seats).
  {
    path: "/pantallas",
    name: "pantallas",
    component: EditorHost,
    props: { which: "pantallas" },
    meta: { group: "Sistema", title: "Pantallas", takeover: true },
  },
  {
    path: "/colecciones",
    name: "colecciones",
    component: EditorHost,
    props: { which: "colecciones" },
    meta: { group: "Sistema", title: "Colecciones", takeover: true },
  },
  // ── Legacy URLs → unified sections (deep-link/bookmark safety; entry points
  //    themselves were rewired off these by #36). ──
  { path: "/ajustes/sistema", redirect: "/ajustes/datos" },
  {
    path: "/ajustes/sistema/:section",
    redirect: (to) => LEGACY_SYSTEM[String(to.params.section)] ?? "/ajustes/datos",
  },
  { path: "/ajustes/usuario", redirect: "/ajustes/perfil" },
  // Personal section keys are unchanged, so map straight through.
  { path: "/ajustes/usuario/:section", redirect: (to) => `/ajustes/${to.params.section}` },
  // Ex-sidebar device paths (Terminales/Impresoras/Estaciones) → their new home
  // as settings · Dispositivos sections (#36 moved them off the sidebar).
  { path: "/terminales", redirect: "/ajustes/terminales" },
  { path: "/impresoras", redirect: "/ajustes/impresoras" },
  { path: "/estaciones", redirect: "/ajustes/estaciones" },
];

// The product sheet routes — the row → sheet hero path (ticket 04). Both render
// the real editor: `nuevo` opens a blank sheet, `:id` loads that product from the
// mock layer. `nuevo` is a static segment so it outranks the `:id` param.
const productSheetRoutes: RouteRecordRaw[] = [
  {
    path: "/productos/nuevo",
    name: "producto-nuevo",
    component: ProductSheet,
    meta: { group: "Carta", title: "Nuevo producto" },
  },
  {
    path: "/productos/:id",
    name: "producto",
    component: ProductSheet,
    meta: { group: "Carta", title: "Productos" },
  },
];

// Net-new collections (ticket 03): a collection created in «Colecciones» has no
// NAV entry yet — runtime nav wiring is fog — but its `CrudScreen` must still be
// reachable to prove the round-trip. One static parametric route resolves ANY
// collection by key; `CrudScreen` derives its descriptor from `route.path`, which
// `deriveDescriptorByPath` matches against `/coleccion/${col.key}`.
const collectionRoutes: RouteRecordRaw[] = [
  {
    path: "/coleccion/:key",
    name: "coleccion",
    component: CrudScreen,
    meta: { group: "Colecciones", title: "Colección" },
  },
];

// TEMPORARY: Nuxt UI v4 smoke route (design-system ticket 01). Reachable at
// /backoffice/smoke to prove the library renders; remove once adoption is proven.
const smokeRoutes: RouteRecordRaw[] = [
  {
    path: "/smoke",
    name: "smoke",
    component: () => import("./views/NuxtUiSmoke.vue"),
    meta: { group: "Dev", title: "Nuxt UI smoke" },
  },
];

// The flow canvas editor — one agent per route, opened from the Agentes list.
const agentsRoutes: RouteRecordRaw[] = [
  {
    path: "/agentes/:id",
    name: "agente",
    component: FlowEditor,
    meta: { group: "Automatización", title: "Agente" },
  },
];

const routes: RouteRecordRaw[] = [
  { path: "/", redirect: "/productos" },
  ...navRoutes,
  ...settingsRoutes,
  ...productSheetRoutes,
  ...collectionRoutes,
  ...agentsRoutes,
  ...smokeRoutes,
];

// Must match `base` in vite.config.ts — the Go binary mounts this SPA at
// /backoffice/ in production, so the router history shares that prefix.
export const router = createRouter({
  history: createWebHistory("/backoffice/"),
  routes,
});
