// Seed the tariffs collections (ticket 08, HioPOS lesson #3). Two named context
// price lists over the seeded catalog: "Terraza" (a few drinks cost more on the
// terrace) and "Happy hour" (cheaper wine + beer-hours pricing). Each carries ONLY
// the products whose price differs — every other product keeps its base PVP via
// the `priceFor` seam (modules/tariffs/domain/pricing.ts). Product ids match
// seed/products.ts (p_12 copa de vino tinto, p_13 agua, p_14 café solo).
import type { Tariff, TariffPrice } from "../../../generated/tariffs/types";
import { seedRecord } from "./seed-record";

export const seedTariffs: Tariff[] = [
  seedRecord("pos_tariffs", "tar_terraza", { name: "Terraza", note: "Precios de terraza (bebidas +)" }),
  seedRecord("pos_tariffs", "tar_happy", { name: "Happy hour", note: "18–20 h · vino más barato" }),
];

// Overrides in cents. Terraza: agua 1,80 → 2,00 · café 1,50 → 1,70 · copa 3,20 →
// 3,60. Happy hour: copa de vino tinto 3,20 → 2,50.
export const seedTariffPrices: TariffPrice[] = [
  seedRecord("tariff_prices", "tp_ter_agua", { tariff_id: "tar_terraza", product_id: "p_13", price_cents: 200 }),
  seedRecord("tariff_prices", "tp_ter_cafe", { tariff_id: "tar_terraza", product_id: "p_14", price_cents: 170 }),
  seedRecord("tariff_prices", "tp_ter_vino", { tariff_id: "tar_terraza", product_id: "p_12", price_cents: 360 }),
  seedRecord("tariff_prices", "tp_happy_vino", { tariff_id: "tar_happy", product_id: "p_12", price_cents: 250 }),
];
