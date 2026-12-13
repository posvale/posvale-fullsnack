// The bulk price-change calculator (ticket 08 follow-up) — the pure, framework-
// free rules behind the Tarifas screen's "aplicar cálculo" modal. Given a starting
// price in cents and a change spec, it returns the new price in cents. Editing a
// whole tariff one product at a time is unusable, so the manager builds one
// calculation (−10 %, +0,50 €, fijar 9,95 €…) and applies it to the selected
// products at once; the view-model then writes each result as an override.

/** The kind of change to apply. */
export const PRICE_OPS = [
  "discount_pct",
  "increase_pct",
  "delta_fixed",
  "set_fixed",
] as const;
export type PriceOp = (typeof PRICE_OPS)[number];

/** Optional rounding of the result — plain steps plus the ,95 / ,99 endings. */
export const ROUND_MODES = [
  "none",
  "nearest_05",
  "nearest_10",
  "nearest_50",
  "nearest_100",
  "end_95",
  "end_99",
] as const;
export type RoundMode = (typeof ROUND_MODES)[number];

/** Where the calculation starts from: the product's base PVP, or its current
 *  price in this tariff (the override if any, else base). */
export type PriceBasis = "base" | "current";

export interface PriceChange {
  op: PriceOp;
  /** For `*_pct` this is a percentage (10 = 10 %); for the fixed ops it is CENTS
   *  (the view-model converts the euros the user typed). */
  amount: number;
  basis: PriceBasis;
  round: RoundMode;
}

/** Round a cent amount to the nearest multiple of `step`. */
function roundToStep(cents: number, step: number): number {
  return Math.round(cents / step) * step;
}

/** Round to the nearest amount whose cents end in `ending` (e.g. 95 → x,95). */
function roundToEnding(cents: number, ending: number): number {
  return Math.round((cents - ending) / 100) * 100 + ending;
}

/** Apply a rounding mode to a cent amount. */
export function roundCents(cents: number, mode: RoundMode): number {
  switch (mode) {
    case "nearest_05":
      return roundToStep(cents, 5);
    case "nearest_10":
      return roundToStep(cents, 10);
    case "nearest_50":
      return roundToStep(cents, 50);
    case "nearest_100":
      return roundToStep(cents, 100);
    case "end_95":
      return roundToEnding(cents, 95);
    case "end_99":
      return roundToEnding(cents, 99);
    default:
      return cents;
  }
}

/**
 * The new price (cents) for one product under a change spec, starting from
 * `startCents` (the base PVP or the current tariff price — the view-model picks
 * per `spec.basis`). Never returns a negative price.
 */
export function applyPriceChange(startCents: number, spec: PriceChange): number {
  let raw: number;
  switch (spec.op) {
    case "discount_pct":
      raw = startCents * (1 - spec.amount / 100);
      break;
    case "increase_pct":
      raw = startCents * (1 + spec.amount / 100);
      break;
    case "delta_fixed":
      raw = startCents + spec.amount;
      break;
    case "set_fixed":
      raw = spec.amount;
      break;
  }
  return Math.max(0, roundCents(Math.round(raw), spec.round));
}
