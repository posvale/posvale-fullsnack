// Per-venue settings + the derived business day (FrontRest-adoption tickets 01,
// 02, 08). The venue is the one owner of "when the day rolls" (breaking hour) and
// the handful of till-behaviour toggles the backoffice configures and the POS
// applies. Framework-free; money is integer cents, matching the order domain.

/**
 * The backoffice-configured settings for a venue. One row per venue in the mock
 * (the real backend scopes these on a `venues` collection). Each field notes the
 * FrontRest-adoption ticket that owns it, so the seam stays traceable.
 */
export interface VenueSettings {
  id: string;
  name: string;
  /**
   * Ticket 01 — the breaking hour, as minutes since local midnight (0–1439,
   * default 300 = 05:00). Sales before this time book to the previous business
   * day. One value per venue: terminals in a venue must agree on the day or the
   * consolidated Z and cross-terminal reports break.
   */
  breakingMinutes: number;
  /**
   * Ticket 02 — require an active operator to sell. Default ON; OFF stamps the
   * seeded synthetic "house" operator so the actor is non-nullable everywhere.
   */
  requireOperator: boolean;
  /**
   * Ticket 08 — blind cash count: the operator declares the Z without seeing the
   * expected total / variance (a supervisor sees the full reconciliation).
   */
  blindCount: boolean;
  /** Ticket 08 — the standard float, in cents; pre-fills the keep-amount at Z. */
  standardFloatCents: number;
  /** Ticket 08 — show the Z report to the operator who cut it. */
  showZToOperator: boolean;
}

/** Two-digit zero-pad for the `YYYY-MM-DD` business-day string. */
function pad2(n: number): string {
  return n < 10 ? "0" + n : String(n);
}

/** Format a Date's venue-local calendar parts as a plain `YYYY-MM-DD` string. */
function localYmd(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/**
 * Derive the business day a timestamp belongs to (ticket 01):
 * `business_day = local_date(timestamp − breaking_hour)`. The offset is
 * subtracted from the venue-local timestamp and the calendar date taken — the
 * "night belongs to yesterday" notion is human-local, not UTC. The new day begins
 * *at* the breaking hour (inclusive), matching the subtraction. Returns a plain
 * `YYYY-MM-DD` string, never a timestamp.
 *
 * Worked example (breaking hour 05:00 → `breakingMinutes` 300):
 *   `28th 23:30 → 28` · `29th 03:00 → 28` · `29th 05:00 → 29` · `29th 06:00 → 29`.
 *
 * In the real backend this is computed server-side at write time and stamped
 * immutably per sale; the terminal only *displays* it. This pure function is that
 * rule, shared by the mock stamp and the display.
 *
 * @param at  the sale timestamp — an ISO string or a Date (venue-local clock).
 * @param breakingMinutes  minutes since local midnight the day rolls at.
 */
export function businessDay(at: string | Date, breakingMinutes: number): string {
  const d = at instanceof Date ? new Date(at.getTime()) : new Date(at);
  d.setMinutes(d.getMinutes() - breakingMinutes);
  return localYmd(d);
}

/** Format `breakingMinutes` back to a human `HH:MM` for the backoffice field. */
export function formatBreakingHour(breakingMinutes: number): string {
  const h = Math.floor(breakingMinutes / 60);
  const m = breakingMinutes % 60;
  return `${pad2(h)}:${pad2(m)}`;
}

/** Parse a backoffice `HH:MM` breaking-hour input to minutes since midnight. */
export function parseBreakingHour(hhmm: string): number {
  const [h, m] = hhmm.split(":").map((s) => Number.parseInt(s, 10));
  return (h || 0) * 60 + (m || 0);
}
