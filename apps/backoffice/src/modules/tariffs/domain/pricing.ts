// The pricing seam (ticket 08, HioPOS lesson #3) — the ONE pure function that
// resolves a product's effective price in a context. Framework-free: no Vue, no
// neverthrow, no infrastructure. This is the boundary the FUTURE frontoffice sell
// path must read through instead of `product.price_cents` directly — so tariffs,
// and later ofertas, slot in without touching every price read. The backoffice
// only *authors* tariffs (the Tarifas screen + the floor designer's per-table
// assignment); applying them at sell time is the frontoffice effort (out of scope
// on this map).

/** The shape `priceForProduct` needs from a tariff override row. */
export interface PriceOverride {
  tariff_id: string;
  product_id: string;
  price_cents: number;
}

/** A table/zone-shaped record carrying an optional tariff assignment. */
interface HasTariff {
  tariff_id: string | null;
}

/**
 * The effective price of a product under a tariff. The BASE price lives on the
 * product; a tariff only overrides the products whose price differs, so with no
 * tariff (or no override row for this product) the base price stands.
 */
export function priceForProduct(
  basePriceCents: number,
  productId: string,
  tariffId: string | null,
  overrides: readonly PriceOverride[],
): number {
  if (!tariffId) return basePriceCents;
  const hit = overrides.find(
    (o) => o.tariff_id === tariffId && o.product_id === productId,
  );
  return hit ? hit.price_cents : basePriceCents;
}

/**
 * The tariff that applies to a table: its own assignment wins, else the zone's,
 * else none (base pricing). Mirrors HioPOS "tarifa por mesa" overriding "tarifa
 * por sala". Either argument may be null (an unassigned table or a table with no
 * zone context).
 */
export function resolveTariffId(
  table: HasTariff | null,
  zone: HasTariff | null,
): string | null {
  return table?.tariff_id ?? zone?.tariff_id ?? null;
}
