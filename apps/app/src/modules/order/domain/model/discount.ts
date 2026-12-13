// Discounts — line-level and order-level, percent or amount (FrontRest-adoption
// ticket 05). Framework-free, integer cents. A discount reduces gross *before*
// the tax split so `base`/`taxByRate` stay reconciled (see totals.ts). The
// magnitude is resolved to a frozen `appliedCents` at apply time; a later qty
// change never silently re-scales a fixed figure.

/** How a discount magnitude is expressed. Fixed by the reason (05 §5). */
export type DiscountType = "percent" | "amount";

/**
 * A discount as it rides on a line or the order. `appliedCents` is the resolved,
 * frozen magnitude (always ≥ 0) — the number the receipt and the audit event
 * show. `value` + `type` are kept for display ("−20 %"). `reasonId` ties to a
 * `discount`-kind reason (always required, 05 §5).
 */
export interface Discount {
  type: DiscountType;
  value: number;
  reasonId: string;
  appliedCents: number;
}

/** A line discount and an order discount are the same shape, on different scopes. */
export type LineDiscount = Discount;
export type OrderDiscount = Discount;

/**
 * Resolve a discount magnitude against a gross, clamped to `[0, gross]` so a
 * discount never exceeds what it reduces nor goes negative. Percent scales the
 * gross; amount is the fixed figure. This is the frozen `appliedCents`.
 */
export function resolveDiscountCents(
  grossCents: number,
  type: DiscountType,
  value: number,
): number {
  const raw = type === "percent" ? Math.round((grossCents * value) / 100) : value;
  return Math.max(0, Math.min(raw, grossCents));
}

/**
 * Resolve the magnitude a discount is applied at, honouring a reason's
 * `modifiable` flag (05 §5): when modifiable, the operator may edit the value
 * **downward** from the reason's default (the default is the ceiling), never
 * below 0; when not modifiable, the default applies as-is. The "set price to X"
 * flow (§4) waives this ceiling and does NOT route through here. `value` here is
 * a percent or cents depending on the reason's `valueType` — the clamp is the
 * same either way.
 */
export function resolveDiscountMagnitude(opts: {
  modifiable: boolean;
  defaultValue: number;
  requested?: number;
}): number {
  if (!opts.modifiable || opts.requested == null) return opts.defaultValue;
  return Math.max(0, Math.min(opts.requested, opts.defaultValue));
}

/**
 * The "set price to X" flow (05 §4): a manager price-set is an amount line
 * discount = `(currentUnit − targetUnit) × qty`, basis current unit, floored at 0
 * (a giveaway is a *comp*, not a negative-price line). Returns the `appliedCents`.
 */
export function setPriceToCents(
  currentUnitCents: number,
  qty: number,
  targetUnitCents: number,
): number {
  const target = Math.max(0, targetUnitCents);
  return Math.max(0, (currentUnitCents - target) * qty);
}

/**
 * Apportion an integer-cent `amount` across `weights` by each weight's share,
 * settling the penny remainder by largest-remainder so the parts sum *exactly*
 * to `amount`. Used to spread an order discount across the tax rates present
 * (each rate takes its share of gross) so per-rate VAT still reconciles. Weights
 * are the per-rate positive gross; a zero total returns all-zeros.
 */
export function distributeByWeight(amount: number, weights: number[]): number[] {
  const total = weights.reduce((a, b) => a + b, 0);
  if (total <= 0 || amount === 0) return weights.map(() => 0);
  const exact = weights.map((w) => (amount * w) / total);
  const floors = exact.map((x) => Math.floor(x));
  let remainder = amount - floors.reduce((a, b) => a + b, 0);
  // Hand the leftover cents to the largest fractional parts, one each.
  const order = exact
    .map((x, i) => ({ i, frac: x - Math.floor(x) }))
    .sort((a, b) => b.frac - a.frac);
  const out = [...floors];
  for (const { i } of order) {
    if (remainder <= 0) break;
    out[i] = (out[i] ?? 0) + 1;
    remainder--;
  }
  return out;
}
