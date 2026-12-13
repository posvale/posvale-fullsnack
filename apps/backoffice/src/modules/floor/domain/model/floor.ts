// The floor-plan domain entities — Zone and Table — a bespoke feature (the floor
// designer, ticket 05: snap-to-grid geometry, layout rules, no-delete-mid-service)
// so it is hand-modelled. Framework-free. `pos_zones` is the flat header;
// `pos_tables` carries the real geometry the designer WRITES and the frontoffice
// Sala reads (ep-floorplan) — the same rows in both apps.

/**
 * A default line auto-added to every ticket opened in a zone/table — the HioPOS
 * "artículo por defecto" (cubiertos / couvert / bread charge). `per_guest` adds
 * one per diner (the seats count) rather than one per table. This is the model
 * seam (ticket 08, HioPOS lesson #3); the frontoffice applies it at open-table
 * time and the backoffice editor for it is a follow-on (no zone-settings surface
 * yet — see the map's Not-yet-specified).
 */
export interface DefaultItem {
  product_id: string;
  per_guest: boolean;
}

/** A zone tab in the floor designer / Sala (`pos_zones`). */
export interface ZoneFields {
  name: string;
  sort: number;
  /**
   * An optional backdrop for the zone — a photo or drawing of the real room the
   * manager lays tables over (so the decoration need not be drawn by hand). A
   * URL or a data URI; null when the zone has no backdrop.
   */
  background_image: string | null;
  /**
   * The price tariff (`pos_tariffs`) this zone sells at — HioPOS "tarifa por
   * sala" (e.g. "Terraza"). null = the base price on each product. A table may
   * override this (`Table.tariff_id`); the `priceFor` seam resolves the winner.
   */
  tariff_id: string | null;
  /** Lines auto-added to every ticket in this zone (cubiertos). */
  default_items: DefaultItem[];
}

export interface Zone extends ZoneFields {
  id: string;
  created: string;
  updated: string;
  collectionId: string;
  collectionName: "pos_zones";
}

export type ZoneCreate = ZoneFields;
export type ZoneUpdate = Partial<ZoneFields>;

/** A table's footprint shape on the canvas. */
export const TABLE_SHAPES = ["square", "rect", "circle"] as const;
export type TableShape = (typeof TABLE_SHAPES)[number];

/**
 * Live service state. The backoffice designer only ever writes `free` geometry;
 * the field exists because it is the same `pos_tables` record the frontoffice
 * Sala drives, and keeping the column here means the two apps share one shape.
 */
export const TABLE_STATES = ["free", "occupied", "bill"] as const;
export type TableState = (typeof TABLE_STATES)[number];

/**
 * A table (`pos_tables`) — the full geometry record: position (`x`,`y`), size
 * (`w`,`h`), `rotation`, `shape`, plus seating, merge policy and the default
 * printer for its comandas. `default_printer_id` null means "route by product"
 * (the designer's `auto`).
 */
export interface TableFields {
  zone_id: string;
  code: string;
  seats: number;
  shape: TableShape;
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number;
  mergeable: boolean;
  default_printer_id: string | null;
  /**
   * The price tariff (`pos_tariffs`) this table sells at — HioPOS "tarifa por
   * mesa", overriding its zone's. null = inherit the zone's tariff (and if the
   * zone has none, the base price on each product). Resolved by the `priceFor`
   * seam (modules/tariffs/domain/pricing.ts).
   */
  tariff_id: string | null;
  /** Lines auto-added to every ticket on this table (cubiertos), overriding the
   *  zone's when non-empty. */
  default_items: DefaultItem[];
  state: TableState;
  current_order_id: string | null;
}

export interface Table extends TableFields {
  id: string;
  created: string;
  updated: string;
  collectionId: string;
  collectionName: "pos_tables";
}

export type TableCreate = TableFields;
export type TableUpdate = Partial<TableFields>;
