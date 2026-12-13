// Seed `pos_zones` + `pos_tables` — the floor geometry for the floor designer,
// the same rows the frontoffice Sala reads.
// The printer routing maps to seeded printer ids; "auto" (route by
// product) becomes a null default_printer_id. Tables seed as `state: "free"` —
// the backoffice designer writes geometry, not live service state.
import type { Zone, Table } from "../../../modules/floor/domain/model/floor";
import { seedRecord } from "./seed-record";

// Zones start with no backdrop; the manager assigns one per zone from the
// designer. (A ready-made pizzería illustration lives at
// `assets/floor-pizzeria.svg` if we later want to offer it as a preset.)
// Planta baja + Barra sell at base price (tariff_id null); Terraza carries the
// "Terraza" tariff (seed/tariffs.ts) so its tables inherit terrace pricing.
// Planta baja seeds one example cubierto (per-guest cover charge, ticket 10) so
// the default-line editor has a visible shape; Barra (stools) carries none.
export const seedZones: Zone[] = [
  seedRecord("pos_zones", "z_baja", { name: "Planta baja", sort: 0, background_image: null, tariff_id: null, default_items: [{ product_id: "p_cubierto", per_guest: true }] }),
  seedRecord("pos_zones", "z_terraza", { name: "Terraza", sort: 1, background_image: null, tariff_id: "tar_terraza", default_items: [{ product_id: "p_cubierto", per_guest: true }] }),
  seedRecord("pos_zones", "z_barra", { name: "Barra", sort: 2, background_image: null, tariff_id: null, default_items: [] }),
];

type Geo = {
  zone_id: string;
  code: string;
  seats: number;
  shape: Table["shape"];
  x: number;
  y: number;
  w: number;
  h: number;
  mergeable: boolean;
  default_printer_id: string | null;
};

// (id, geometry) pairs; the rest of the pos_tables record is constant across the
// seed (rotation 0, free, no order), filled in by the map below.
const GEO: Array<[string, Geo]> = [
  // Planta baja
  ["t_m1", { zone_id: "z_baja", code: "M1", seats: 2, shape: "square", x: 40, y: 60, w: 80, h: 80, mergeable: false, default_printer_id: null }],
  ["t_m2", { zone_id: "z_baja", code: "M2", seats: 2, shape: "square", x: 160, y: 60, w: 80, h: 80, mergeable: false, default_printer_id: null }],
  ["t_m5", { zone_id: "z_baja", code: "M5", seats: 6, shape: "rect", x: 300, y: 60, w: 160, h: 80, mergeable: true, default_printer_id: "prn_cocina" }],
  ["t_m7", { zone_id: "z_baja", code: "M7", seats: 3, shape: "circle", x: 600, y: 60, w: 100, h: 100, mergeable: false, default_printer_id: null }],
  ["t_m3", { zone_id: "z_baja", code: "M3", seats: 4, shape: "rect", x: 40, y: 180, w: 120, h: 80, mergeable: false, default_printer_id: null }],
  ["t_m4", { zone_id: "z_baja", code: "M4", seats: 4, shape: "circle", x: 200, y: 180, w: 100, h: 100, mergeable: false, default_printer_id: null }],
  ["t_m6", { zone_id: "z_baja", code: "M6", seats: 8, shape: "rect", x: 340, y: 180, w: 180, h: 80, mergeable: true, default_printer_id: "prn_cocina" }],
  ["t_m8", { zone_id: "z_baja", code: "M8", seats: 2, shape: "square", x: 600, y: 180, w: 80, h: 80, mergeable: false, default_printer_id: null }],
  ["t_m9", { zone_id: "z_baja", code: "M9", seats: 2, shape: "square", x: 40, y: 300, w: 80, h: 80, mergeable: false, default_printer_id: null }],
  ["t_m10", { zone_id: "z_baja", code: "M10", seats: 3, shape: "circle", x: 160, y: 300, w: 100, h: 100, mergeable: false, default_printer_id: null }],
  ["t_m11", { zone_id: "z_baja", code: "M11", seats: 4, shape: "rect", x: 320, y: 300, w: 120, h: 80, mergeable: false, default_printer_id: null }],
  // Terraza
  ["t_t1", { zone_id: "z_terraza", code: "T1", seats: 2, shape: "circle", x: 40, y: 60, w: 100, h: 100, mergeable: false, default_printer_id: "prn_barra" }],
  ["t_t2", { zone_id: "z_terraza", code: "T2", seats: 4, shape: "circle", x: 180, y: 60, w: 100, h: 100, mergeable: false, default_printer_id: "prn_barra" }],
  ["t_t3", { zone_id: "z_terraza", code: "T3", seats: 2, shape: "circle", x: 320, y: 60, w: 100, h: 100, mergeable: false, default_printer_id: "prn_barra" }],
  ["t_t4", { zone_id: "z_terraza", code: "T4", seats: 4, shape: "circle", x: 40, y: 180, w: 100, h: 100, mergeable: false, default_printer_id: "prn_barra" }],
  ["t_t5", { zone_id: "z_terraza", code: "T5", seats: 2, shape: "circle", x: 180, y: 180, w: 100, h: 100, mergeable: false, default_printer_id: "prn_barra" }],
  ["t_t6", { zone_id: "z_terraza", code: "T6", seats: 6, shape: "rect", x: 320, y: 180, w: 160, h: 100, mergeable: true, default_printer_id: "prn_barra" }],
  // Barra
  ["t_b1", { zone_id: "z_barra", code: "B1", seats: 1, shape: "square", x: 40, y: 70, w: 60, h: 60, mergeable: false, default_printer_id: "prn_barra" }],
  ["t_b2", { zone_id: "z_barra", code: "B2", seats: 1, shape: "square", x: 120, y: 70, w: 60, h: 60, mergeable: false, default_printer_id: "prn_barra" }],
  ["t_b3", { zone_id: "z_barra", code: "B3", seats: 1, shape: "square", x: 200, y: 70, w: 60, h: 60, mergeable: false, default_printer_id: "prn_barra" }],
  ["t_b4", { zone_id: "z_barra", code: "B4", seats: 1, shape: "square", x: 280, y: 70, w: 60, h: 60, mergeable: false, default_printer_id: "prn_barra" }],
];

// Tables seed with no tariff override (`tariff_id: null` → inherit the zone's)
// and no per-table default line; the designer's inspector edits the override.
export const seedTables: Table[] = GEO.map(([id, geo]) =>
  seedRecord("pos_tables", id, {
    ...geo,
    rotation: 0,
    tariff_id: null,
    default_items: [],
    state: "free" as const,
    current_order_id: null,
  }),
);
