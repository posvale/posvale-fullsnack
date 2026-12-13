// Tax-inclusive order totals, grouped by IVA rate — the proto's `totals()`,
// extended for discounts (ticket 05) and comp (ticket 04). Prices are stored
// gross, so VAT is backed out of each line and the taxable base is the remainder.
// A line discount reduces its line's gross; an order discount is distributed
// proportionally across the tax rates present *before* the split, so `base` and
// `taxByRate` are always the post-discount reconciled truth. The single tax split
// lives in lib/money.splitTax, so the receipt and this pane reconcile to the same
// cents.
import { splitTax } from "../../../../lib/money";
import { distributeByWeight, type OrderDiscount } from "./discount";
import { lineGross, type OrderLine } from "./order";

export interface OrderTotals {
  /** Grand total, integer cents, tax-inclusive — the FINAL payable (post all
   * discounts and comp). */
  total: number;
  /** VAT cents keyed by integer rate, e.g. `{ 10: 123, 21: 45 }`. Post-discount. */
  taxByRate: Record<number, number>;
  /** Taxable base: `total - Σ taxByRate`. Post-discount. */
  base: number;
  /** Sum of all discounts applied (line + order), integer cents. Excludes comp
   * (a comp is a separate hospitality act, not a discount). */
  discountCents: number;
}

/**
 * Sum an order into its grand total, per-rate VAT, taxable base and total
 * discount. Steps: (1) each line's post-line-discount gross, grouped by rate;
 * (2) an optional order discount apportioned across those rates by share of
 * gross (largest-remainder, so the parts sum exactly); (3) VAT backed out of each
 * rate's post-discount gross.
 *
 * @param lines  the order lines (a comped line contributes 0; a return is negative).
 * @param orderDiscount  an optional order-level discount with a frozen `appliedCents`.
 */
export function computeTotals(
  lines: OrderLine[],
  orderDiscount?: OrderDiscount,
): OrderTotals {
  // (1) Post-line-discount gross, grouped by rate, in a stable rate order.
  const rates: number[] = [];
  const grossByRate: Record<number, number> = {};
  let lineDiscountSum = 0;
  for (const l of lines) {
    if (!(l.tax in grossByRate)) rates.push(l.tax);
    grossByRate[l.tax] = (grossByRate[l.tax] ?? 0) + lineGross(l);
    if (!l.comp) lineDiscountSum += l.discount?.appliedCents ?? 0;
  }

  // (2) Apportion the order discount across rates by each rate's positive share.
  let orderDiscountCents = 0;
  if (orderDiscount) {
    const weights = rates.map((r) => Math.max(0, grossByRate[r] ?? 0));
    const positiveTotal = weights.reduce((a, w) => a + w, 0);
    orderDiscountCents = Math.max(
      0,
      Math.min(orderDiscount.appliedCents, positiveTotal),
    );
    const shares = distributeByWeight(orderDiscountCents, weights);
    rates.forEach((r, i) => {
      grossByRate[r] = (grossByRate[r] ?? 0) - (shares[i] ?? 0);
    });
  }

  // (3) Back VAT out of each rate's post-discount gross.
  let total = 0;
  const taxByRate: Record<number, number> = {};
  for (const r of rates) {
    const g = grossByRate[r] ?? 0;
    total += g;
    taxByRate[r] = (taxByRate[r] ?? 0) + splitTax(g, r).vatCents;
  }
  const vatSum = Object.values(taxByRate).reduce((a, b) => a + b, 0);
  return {
    total,
    taxByRate,
    base: total - vatSum,
    discountCents: lineDiscountSum + orderDiscountCents,
  };
}
