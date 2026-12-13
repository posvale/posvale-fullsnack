// Seed the modifiers collections — from the products proto's MODS map (racion,
// extras) and the one product that attaches them (Croquetas, p_1). Prices/percent
// come from the proto option labels: "Media ración −40%" → −40 %, "Extra jamón
// +2,00 €" → +200 cents.
import type {
  ModifierGroup,
  Modifier,
  ProductModifierGroup,
} from "../../../generated/modifiers/types";
import { seedRecord } from "./seed-record";

export const seedModifierGroups: ModifierGroup[] = [
  seedRecord("modifier_groups", "mg_racion", { name: "Ración", min_select: 1, max_select: 1, required: true }),
  seedRecord("modifier_groups", "mg_extras", { name: "Extras", min_select: 0, max_select: 3, required: false }),
];

export const seedModifiers: Modifier[] = [
  seedRecord("modifiers", "mod_racion_entera", { group_id: "mg_racion", name: "Ración entera", price_delta_cents: 0, price_delta_pct: null }),
  seedRecord("modifiers", "mod_media_racion", { group_id: "mg_racion", name: "Media ración", price_delta_cents: 0, price_delta_pct: -40 }),
  seedRecord("modifiers", "mod_sin_cebolla", { group_id: "mg_extras", name: "Sin cebolla", price_delta_cents: 0, price_delta_pct: null }),
  seedRecord("modifiers", "mod_extra_jamon", { group_id: "mg_extras", name: "Extra jamón", price_delta_cents: 200, price_delta_pct: null }),
];

export const seedProductModifierGroups: ProductModifierGroup[] = [
  seedRecord("product_modifier_groups", "pmg_croq_racion", { product_id: "p_1", group_id: "mg_racion", sort: 0 }),
  seedRecord("product_modifier_groups", "pmg_croq_extras", { product_id: "p_1", group_id: "mg_extras", sort: 1 }),
];
