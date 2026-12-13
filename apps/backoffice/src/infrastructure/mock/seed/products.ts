// Seed `products` — a 14-row fictional catalog, shaped like the `ep-product`
// schema: category/station names → ids, course label →
// code, `half` 0 → null, and a boolean `sixed` → an `eighty_sixed_until`
// date (Arroz negro is 86'd until late tonight, so the list shows the 86 badge).
import type { Product, ProductFields } from "../../../modules/products/domain/model/product";
import { seedRecord } from "./seed-record";

// Typed factory so each object literal is contextually a ProductFields — keeps
// `course` as its literal-union type (not widened to string) and catches typos.
const p = (id: string, fields: ProductFields): Product =>
  seedRecord("products", id, fields);

export const seedProducts: Product[] = [
  p("p_1", { sku: null, name: "Croquetas de jamón ibérico", price_cents: 950, tax_rate: 10, category_id: "c_entrantes", station_id: "s_caliente", course: "first", allergens: ["Gluten", "Lácteos"], prep_minutes: 8, half_portion_pct: 60, button_color: "#BC5A28", visible_in_pos: true, eighty_sixed_until: null, active: true }),
  p("p_2", { sku: null, name: "Ensalada de la casa", price_cents: 800, tax_rate: 10, category_id: "c_entrantes", station_id: "s_fria", course: "first", allergens: [], prep_minutes: 6, half_portion_pct: null, button_color: "#3C79A0", visible_in_pos: true, eighty_sixed_until: null, active: true }),
  p("p_3", { sku: null, name: "Pulpo a la gallega", price_cents: 1850, tax_rate: 10, category_id: "c_entrantes", station_id: "s_caliente", course: "first", allergens: [], prep_minutes: 12, half_portion_pct: null, button_color: "#BC5A28", visible_in_pos: true, eighty_sixed_until: null, active: true }),
  p("p_4", { sku: null, name: "Gambas al ajillo", price_cents: 1240, tax_rate: 10, category_id: "c_entrantes", station_id: "s_caliente", course: "first", allergens: ["Crustáceos"], prep_minutes: 9, half_portion_pct: null, button_color: "#BC5A28", visible_in_pos: true, eighty_sixed_until: null, active: true }),
  p("p_5", { sku: null, name: "Solomillo de ternera", price_cents: 2200, tax_rate: 10, category_id: "c_principales", station_id: "s_plancha", course: "second", allergens: [], prep_minutes: 14, half_portion_pct: null, button_color: "#B23A2E", visible_in_pos: true, eighty_sixed_until: null, active: true }),
  p("p_6", { sku: null, name: "Entrecot a la brasa", price_cents: 2450, tax_rate: 10, category_id: "c_principales", station_id: "s_plancha", course: "second", allergens: [], prep_minutes: 16, half_portion_pct: null, button_color: "#B23A2E", visible_in_pos: true, eighty_sixed_until: null, active: true }),
  p("p_7", { sku: null, name: "Merluza a la plancha", price_cents: 1700, tax_rate: 10, category_id: "c_principales", station_id: "s_plancha", course: "second", allergens: ["Pescado"], prep_minutes: 12, half_portion_pct: null, button_color: "#3C79A0", visible_in_pos: true, eighty_sixed_until: null, active: true }),
  p("p_8", { sku: null, name: "Arroz negro", price_cents: 1600, tax_rate: 10, category_id: "c_principales", station_id: "s_caliente", course: "second", allergens: ["Pescado", "Crustáceos"], prep_minutes: 20, half_portion_pct: null, button_color: "#211E19", visible_in_pos: true, eighty_sixed_until: "2026-07-27T02:00:00.000Z", active: true }),
  p("p_9", { sku: null, name: "Tortilla de patatas", price_cents: 650, tax_rate: 10, category_id: "c_principales", station_id: "s_caliente", course: "second", allergens: ["Huevo"], prep_minutes: 10, half_portion_pct: 50, button_color: "#B57A1E", visible_in_pos: true, eighty_sixed_until: null, active: true }),
  p("p_10", { sku: null, name: "Tarta de queso", price_cents: 550, tax_rate: 10, category_id: "c_postres", station_id: "s_pase", course: "dessert", allergens: ["Gluten", "Lácteos", "Huevo"], prep_minutes: 3, half_portion_pct: null, button_color: "#8A5CA6", visible_in_pos: true, eighty_sixed_until: null, active: true }),
  p("p_11", { sku: null, name: "Flan casero", price_cents: 450, tax_rate: 10, category_id: "c_postres", station_id: "s_pase", course: "dessert", allergens: ["Lácteos", "Huevo"], prep_minutes: 2, half_portion_pct: null, button_color: "#8A5CA6", visible_in_pos: true, eighty_sixed_until: null, active: true }),
  p("p_12", { sku: null, name: "Copa de vino tinto", price_cents: 320, tax_rate: 21, category_id: "c_bebidas", station_id: "s_barra", course: null, allergens: ["Sulfitos"], prep_minutes: 1, half_portion_pct: null, button_color: "#8A5CA6", visible_in_pos: true, eighty_sixed_until: null, active: true }),
  p("p_13", { sku: null, name: "Agua mineral", price_cents: 180, tax_rate: 10, category_id: "c_bebidas", station_id: "s_barra", course: null, allergens: [], prep_minutes: 1, half_portion_pct: null, button_color: "#3C79A0", visible_in_pos: false, eighty_sixed_until: null, active: true }),
  p("p_14", { sku: null, name: "Café solo", price_cents: 150, tax_rate: 10, category_id: "c_bebidas", station_id: "s_barra", course: null, allergens: [], prep_minutes: 2, half_portion_pct: null, button_color: "#BC5A28", visible_in_pos: true, eighty_sixed_until: null, active: true }),
  // Cubierto / pan — the per-diner cover charge auto-added as a zone default line
  // (ticket 10). Not sold as a button (visible_in_pos false); it rides on the
  // ticket via the floor's `default_items`.
  p("p_cubierto", { sku: null, name: "Cubierto / pan", price_cents: 190, tax_rate: 10, category_id: "c_entrantes", station_id: null, course: null, allergens: ["Gluten"], prep_minutes: null, half_portion_pct: null, button_color: "#8A7A63", visible_in_pos: false, eighty_sixed_until: null, active: true }),
];
