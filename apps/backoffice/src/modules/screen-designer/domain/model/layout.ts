// The service-screen layout model (posvale-sellscreen-designer, ticket 01) — the
// layout-as-data seam. A `ScreenLayout` is the persisted document a service
// screen is designed FROM: which zones exist, their portions of a 12-grid, the
// fixed component each hosts and its props, and the nested action slots (which
// actions they carry). It is, for service screens, the analog of what
// schema-as-data (crud/schema/model.ts) is for the schema.
//
// The shape is fixed:
// 5 fixed zones, each with a fixed component; side zones take a discrete `span`
// of the grid and the central area fills the remainder; some zones host nested
// action slots whose purpose is fixed by the parent zone. This module only
// models + seeds it; the editor (ticket 02) edits it through the repository, and
// the frontoffice runtime reads it later (another effort).
//
// It is deliberately PB-shaped: PocketBase would store one record per screen in
// a `screen_layouts` collection with this document as structured JSON, so
// swapping the mock store for a `PbScreenLayoutRepository` stays a one-line
// change at di/container.ts. Framework-free (no Vue), like floor.ts.

/** Horizontal layout is a grid of this many portions; side zones take a discrete
 *  span, the central area fills the remainder. */
export const GRID = 12;

/** The five fixed zones, in composition order. Identity is locked: the editor
 *  toggles/resizes/configures them but never adds, removes or renames a zone. */
export const ZONE_KEYS = [
  "top_bar",
  "category_rail",
  "central_area",
  "order_panel",
  "actions_footer",
] as const;
export type ZoneKey = (typeof ZONE_KEYS)[number];

/** The component a zone hosts — fixed per zone (a rail is always a rail). */
export type ComponentType = "status" | "rail" | "grid" | "ticket" | "actions";

/** The purpose that scopes an action slot's catalog — fixed by its parent zone.
 *  `table` = sale/table ops, `ticket` = ticket/line ops, `pay` = payment, `free`
 *  = the free footer bar. */
export const ACTION_PURPOSES = ["table", "ticket", "pay", "free"] as const;
export type ActionPurpose = (typeof ACTION_PURPOSES)[number];

/**
 * A nested action slot — a grid of action buttons scoped to the parent zone's
 * purpose. Its rows are DERIVED from the number of actions and `columns`; the
 * chosen `actions` are ids from the purpose's catalog (action-catalog.ts), kept
 * in catalog order so buttons stay stable.
 */
export interface ActionSlot {
  /** Stable slot key, unique within its layout (e.g. `top_bar_left`). */
  key: string;
  /** Fixed by the parent zone — the editor shows it read-only. */
  purpose: ActionPurpose;
  enabled: boolean;
  /** Button columns; rows follow from the action count. */
  columns: number;
  /** Chosen action ids, from the purpose's catalog, in catalog order. */
  actions: string[];
}

// ---- component props (config) ----------------------------------------------
// Each fixed component carries its own prop shape. Props mutate the canvas live
// in the editor. `span` is a Zone-level field (portions of the grid), not a prop.

/** `status` (top bar) — which status chips the bar shows. */
export interface StatusProps {
  showShift: boolean;
  showWaiter: boolean;
  showClock: boolean;
}

/** `rail` (category rail) — lateral column vs top tabs, and counts. */
export interface RailProps {
  position: "lateral" | "top_tabs";
  showCounts: boolean;
}

/** `grid` (product grid) — density and which family it shows. */
export interface GridProps {
  columns: number;
  tileSize: "s" | "m" | "l";
  /** `all` = follow the active category; otherwise a fixed family id. */
  family: string;
  showPrice: boolean;
  showTax: boolean;
}

/** `ticket` (order panel) — totals block + the fixed Cobrar CTA size. */
export interface TicketProps {
  showTotals: boolean;
  showTaxBreakdown: boolean;
  /** The fixed Cobrar CTA is large and accent-tinted (not an action). */
  bigCobrar: boolean;
}

/** `actions` (footer) — the footer's grid is its single slot, so no extra props. */
export type ActionsProps = Record<string, never>;

export type ZoneProps =
  | StatusProps
  | RailProps
  | GridProps
  | TicketProps
  | ActionsProps;

/** A permissive, typed patch over any component's props — the intersection makes
 *  every known prop key optional, so the editor can commit one prop at a time. */
export type ZonePropsPatch = Partial<
  StatusProps & RailProps & GridProps & TicketProps
>;

/**
 * One of the five fixed zones. `span` is its portion of the 12-grid: side zones
 * (`category_rail` lateral, `order_panel`) take a discrete span; `central_area`
 * has `span: null` (fills the remainder); `top_bar` and `actions_footer` are
 * full-width bands (`span: null`). Disabling a zone reclaims its space.
 */
export interface Zone {
  key: ZoneKey;
  name: string;
  /** Fixed per zone; the editor never changes it. */
  component: ComponentType;
  enabled: boolean;
  span: number | null;
  props: ZoneProps;
  /** Nested action slots (0..2); the footer models its grid as one slot. */
  slots: ActionSlot[];
}

/** Mobile reflow strategy. Only `responsive` is modelled; the independent
 *  `bifurcado` mode is map fog and out of scope here. */
export type MobileMode = "responsive";

/**
 * A service screen's persisted layout document — one per screen. `venta` is the
 * seeded sale screen (`system: true`). PB would hold one `screen_layouts` record
 * per screen with this as structured JSON.
 */
export interface ScreenLayout {
  key: string;
  name: string;
  /** A screen we ship with the POS — undeletable, its identity fixed. The venta
   *  seed is `system`; net-new screens (CRUD, a later ticket) are `false`. */
  system: boolean;
  mobileMode: MobileMode;
  zones: Zone[];
}

// ---- the venta seed --------------------------------------------------------
// Transcribed 1:1 from the validated proto's `zones` array. The exact spans,
// default columns and seeded actions are the proto's — this is the spec.

/** A fresh copy of the seeded sale screen. A factory (not a constant) so callers
 *  — the mock store's seed and its reset — never share mutable structure. */
export function seedSellLayout(): ScreenLayout {
  return {
    key: "venta",
    name: "Venta",
    system: true,
    mobileMode: "responsive",
    zones: [
      {
        key: "top_bar",
        name: "Barra superior",
        component: "status",
        enabled: true,
        span: null,
        props: { showShift: true, showWaiter: true, showClock: true },
        slots: [
          {
            key: "top_bar_left",
            purpose: "table",
            enabled: false,
            columns: 2,
            actions: ["comensales", "nota_mesa"],
          },
          {
            key: "top_bar_right",
            purpose: "table",
            enabled: true,
            columns: 2,
            actions: ["enviar_cocina", "cambiar_mesa"],
          },
        ],
      },
      {
        key: "category_rail",
        name: "Rail de categorías",
        component: "rail",
        enabled: true,
        span: 2,
        props: { position: "lateral", showCounts: true },
        slots: [],
      },
      {
        key: "central_area",
        name: "Área central",
        component: "grid",
        enabled: true,
        span: null,
        props: {
          columns: 3,
          tileSize: "m",
          family: "all",
          showPrice: true,
          showTax: true,
        },
        slots: [],
      },
      {
        key: "order_panel",
        name: "Panel de pedido",
        component: "ticket",
        enabled: true,
        span: 4,
        props: { showTotals: true, showTaxBreakdown: true, bigCobrar: true },
        slots: [
          {
            key: "order_ticket",
            purpose: "ticket",
            enabled: true,
            columns: 3,
            actions: ["borrar_linea", "descuento", "fraccionar"],
          },
          {
            key: "order_pay",
            purpose: "pay",
            enabled: false,
            columns: 2,
            actions: ["pago_visa", "efectivo_exacto"],
          },
        ],
      },
      {
        key: "actions_footer",
        name: "Footer de acciones",
        component: "actions",
        enabled: true,
        span: null,
        props: {},
        slots: [
          {
            key: "footer",
            purpose: "free",
            enabled: true,
            columns: 4,
            actions: ["abrir_cajon", "buscar_producto", "cliente", "aparcar_venta"],
          },
        ],
      },
    ],
  };
}
