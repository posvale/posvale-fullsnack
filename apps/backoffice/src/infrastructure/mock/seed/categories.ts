// Seed `pos_categories` — the four touch-grid categories, given
// stable ids products reference and colours from the swatch palette.
import type { Category } from "../../../generated/categories/types";
import { seedRecord } from "./seed-record";

export const seedCategories: Category[] = [
  seedRecord("pos_categories", "c_entrantes", { name: "Entrantes", sort: 0, color: "#12715A" }),
  seedRecord("pos_categories", "c_principales", { name: "Principales", sort: 1, color: "#B23A2E" }),
  seedRecord("pos_categories", "c_postres", { name: "Postres", sort: 2, color: "#8A5CA6" }),
  seedRecord("pos_categories", "c_bebidas", { name: "Bebidas", sort: 3, color: "#3C79A0" }),
];
