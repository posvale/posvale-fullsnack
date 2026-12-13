// MOCK STAND-IN — generated-shape types for the tariffs pricing module
// (posvale-backoffice-build ticket 08, HioPOS lesson #3: "price is not a field on
// the product — there are price tariffs assignable per sala/mesa"). Two flat
// collections: a `pos_tariffs` header (a named context price list, e.g. "Terraza")
// and its `tariff_prices` per-product overrides. The BASE price stays on the
// product (`product.price_cents`) — a tariff only carries the products whose price
// differs in that context; a product with no override row falls back to base. The
// `priceFor` seam (modules/tariffs/domain/pricing.ts) resolves the effective
// price. See generated/categories/types.ts for why this is hand-written for now.

/** The `pos_tariffs` header — a named context price list (a HioPOS "tarifa"). */
export interface TariffFields {
  name: string;
  /** A free note ("Terraza +10 %", "Happy hour 18–20 h"); null when blank. */
  note: string | null;
}

export interface Tariff extends TariffFields {
  id: string;
  created: string;
  updated: string;
  collectionId: string;
  collectionName: "pos_tariffs";
}

export type TariffCreate = TariffFields;
export type TariffUpdate = Partial<TariffFields>;

/**
 * A `tariff_prices` override row — this tariff sets `price_cents` for one product,
 * replacing the product's base PVP in that context. A product with no row for the
 * tariff keeps its base price (so a tariff only lists what it changes).
 */
export interface TariffPriceFields {
  tariff_id: string;
  product_id: string;
  price_cents: number;
}

export interface TariffPrice extends TariffPriceFields {
  id: string;
  created: string;
  updated: string;
  collectionId: string;
  collectionName: "tariff_prices";
}

export type TariffPriceCreate = TariffPriceFields;
export type TariffPriceUpdate = Partial<TariffPriceFields>;
