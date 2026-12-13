// Tip calculators (FrontRest-adoption ticket 06). A tip is decided at the tender,
// per sub-ticket, by one of four methods. Framework-free, integer cents. These
// resolve a method + inputs into the frozen `Tip.amountCents` the tender settles.
import type { Tip, TipMethod } from "./tender";

/** A percent tip on the payable (also the shape of a payment-type-defined %). */
export function tipPercentCents(payableCents: number, pct: number): number {
  return Math.max(0, Math.round((payableCents * pct) / 100));
}

/**
 * A redondeo / keep-the-change tip (cash only): the un-returned change becomes
 * the tip, forcing change to 0. `given` must cover the payable; the surplus is
 * the tip. Returns 0 if the customer isn't overpaying.
 */
export function tipRoundCents(payableCents: number, givenCents: number): number {
  return Math.max(0, givenCents - payableCents);
}

/**
 * Resolve a tip method into a `Tip`. `percent`/`payment_type` read `pct`;
 * `amount` reads `amountCents`; `round` reads `givenCents` against the payable.
 * A single entry point so the tender step freezes the tip uniformly.
 */
export function resolveTip(
  method: TipMethod,
  payableCents: number,
  opts: { pct?: number; amountCents?: number; givenCents?: number } = {},
): Tip {
  switch (method) {
    case "percent":
    case "payment_type":
      return { method, amountCents: tipPercentCents(payableCents, opts.pct ?? 0) };
    case "amount":
      return { method, amountCents: Math.max(0, opts.amountCents ?? 0) };
    case "round":
      return {
        method,
        amountCents: tipRoundCents(payableCents, opts.givenCents ?? payableCents),
      };
  }
}
