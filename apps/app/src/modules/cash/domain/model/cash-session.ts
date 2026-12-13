// The cash session + Z / arqueo (FrontRest-adoption ticket 08). A CashSession is
// the per-terminal drawer envelope the Z operates on — distinct from 01's derived
// business day. Framework-free, integer cents. The Z declares a denomination
// grid, and variance is CASH-ONLY (card/bizum are info-only, not in the drawer).

/**
 * The euro denominations, in cents, that the Z count grid captures (€0,01 …
 * €500). Ordered ascending so the grid renders low→high.
 */
export const DENOMINATIONS: readonly number[] = [
  1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000,
];

/** A declared count per denomination (cents → count). Missing = 0. */
export type DenominationCounts = Record<number, number>;

/** The Z snapshot frozen when a session is cut (ticket 08 §1). */
export interface ZSnapshot {
  denoms: DenominationCounts;
  /** Σ denom×count — what the operator physically declared. */
  declaredCents: number;
  /** float + cash receipts + cash_in − cash_out (cash-only). */
  expectedCents: number;
  /** declared − expected (surplus positive, shortage negative). */
  varianceCents: number;
}

/** A per-terminal drawer session (ticket 08). Spans operator switches; a session
 * may span midnight (the Z report breaks totals by business_day). */
export interface CashSession {
  id: string;
  terminalId: string;
  venueId: string;
  /** The operator who opened it; `closedBy` is set when the Z is cut. */
  openedBy: string;
  closedBy?: string;
  /** Derived per 01 at open (a session may still span the rollover). */
  businessDay: string;
  openingFloatCents: number;
  openedAt: string;
  closedAt?: string;
  status: "open" | "closed";
  /** Frozen on close. */
  z?: ZSnapshot;
}

/** Σ denom×count over a declared grid, in cents. */
export function sumDenoms(denoms: DenominationCounts): number {
  return DENOMINATIONS.reduce((sum, d) => sum + d * (denoms[d] ?? 0), 0);
}

/**
 * The expected cash in the drawer (ticket 08 §4) — CASH ONLY:
 * `opening_float + cash receipts + cash_in − cash_out`. Card/bizum tenders never
 * enter here (they aren't in the drawer); they appear info-only on the Z report.
 */
export function expectedCash(parts: {
  openingFloatCents: number;
  cashReceiptsCents: number;
  cashInCents: number;
  cashOutCents: number;
}): number {
  return (
    parts.openingFloatCents +
    parts.cashReceiptsCents +
    parts.cashInCents -
    parts.cashOutCents
  );
}

/** Build the Z snapshot from a declared grid + the expected figure (§3). */
export function buildZSnapshot(
  denoms: DenominationCounts,
  expectedCents: number,
): ZSnapshot {
  const declaredCents = sumDenoms(denoms);
  return {
    denoms,
    declaredCents,
    expectedCents,
    varianceCents: declaredCents - expectedCents,
  };
}

/**
 * At Z the operator keeps `keepCents` as the next session's opening float
 * (default = the venue's standard float); the remainder is withdrawn as a
 * `cash_out{to_safe}` ("save opening balance", §9). Returns the amount to
 * withdraw, floored at 0.
 */
export function floatWithdrawal(declaredCents: number, keepCents: number): number {
  return Math.max(0, declaredCents - keepCents);
}
