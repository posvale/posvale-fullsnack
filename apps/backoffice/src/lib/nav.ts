// The backoffice sidebar structure — the single source of truth for both the
// sidebar chrome (AdminShell) and the route table (router.ts), so the two can
// never drift.
//
// `auto` marks a screen the plan generates from a schema.yaml (categorías,
// modificadores) rather than a bespoke design — rendered with a small "auto"
// tag. Both route to the one generic CrudScreen (ticket 06), which resolves its
// per-collection descriptor from the route path; Turnos and Ventas
// (transactional, a later effort) still fall through to a placeholder. The
// device entities (Terminales/Impresoras/Estaciones) left the sidebar for
// settings · Dispositivos (map #33, ticket #36).

export interface NavItem {
  label: string;
  // A leaf item routes (`to`); a parent item omits `to` and carries `children`
  // it expands into (the sidebar's `UNavigationMenu` renders them as a nested,
  // collapsible tree — matching the Nuxt UI USidebar example).
  to?: string;
  // Iconify name (`i-<collection>-<name>`) rendered by `UIcon` / the sidebar's
  // `UNavigationMenu`. Chrome/nav uses lucide (Nuxt UI-native), per the icon
  // consolidation (design-system ticket 04). Was emoji in the proto shell.
  icon: string;
  auto?: boolean;
  /** Nested sub-items — makes this entry an expandable parent, not a link. */
  children?: NavItem[];
  /** Start the nested group expanded (parents only). */
  defaultOpen?: boolean;
}

export interface NavGroup {
  title: string;
  items: NavItem[];
  /** `footer` pins the group to the bottom of the sidebar body (above the user
   *  menu) — the heavy authoring editors live here (map #33). Default is top. */
  placement?: "footer";
}

export const NAV: NavGroup[] = [
  {
    title: "Carta",
    items: [
      { label: "Productos", to: "/productos", icon: "i-lucide-utensils-crossed" },
      { label: "Categorías", to: "/categorias", icon: "i-lucide-tags", auto: true },
      { label: "Modificadores", to: "/modificadores", icon: "i-lucide-sliders-horizontal", auto: true },
      // Tarifas — the bespoke price-by-context editor (ticket 08). Owns its route
      // in router.ts (renders Tarifas.vue, not the generic CrudScreen).
      { label: "Tarifas", to: "/tarifas", icon: "i-lucide-euro" },
    ],
  },
  {
    title: "Local",
    items: [{ label: "Sala", to: "/sala", icon: "i-lucide-map" }],
  },
  {
    title: "Operación",
    items: [
      { label: "Turnos", to: "/turnos", icon: "i-lucide-chart-column" },
      { label: "Ventas", to: "/ventas", icon: "i-lucide-receipt" },
    ],
  },
  // Automatización — the visual flow builder (posvale-agents-platform). Agentes =
  // the flows list + canvas editor; Propuestas = the decide-then-apply inbox.
  {
    title: "Automatización",
    items: [
      { label: "Agentes", to: "/agentes", icon: "i-lucide-bot" },
      { label: "Propuestas", to: "/propuestas", icon: "i-lucide-inbox" },
    ],
  },
  // «Sistema» — the heavy authoring editors, footer-pinned (map #33, ticket #36).
  // These returned to the sidebar from settings: install-once/personal config now
  // lives in the unified settings takeover, but Pantallas (the sell-screen
  // designer) and Colecciones (the schema editor) are day-to-day authoring
  // surfaces, so they stay in the sidebar — pinned to the bottom, above the user
  // menu. Each is a full-window takeover route (with "Volver a la app"), routed
  // in router.ts.
  {
    title: "Sistema",
    placement: "footer",
    items: [
      { label: "Pantallas", to: "/pantallas", icon: "i-lucide-layout-panel-left" },
      { label: "Colecciones", to: "/colecciones", icon: "i-lucide-folder-tree" },
    ],
  },
];
