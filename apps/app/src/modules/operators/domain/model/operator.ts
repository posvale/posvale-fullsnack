// Operator identity + the thin two-level permission model (FrontRest-adoption
// ticket 02). An operator is the who-rang-the-sale identity at the till — its own
// first-class thing, NOT the backoffice `users` admin login and NOT full HR
// (time-clock / labor cost stay DEFER). Framework-free.

/** The two permission levels. Extensible later; a per-action matrix is fog. */
export type OperatorLevel = "operator" | "supervisor";

/** A till operator — defined in backoffice, selected as the active operator at
 * the POS. `pin` is hashed by the real backend; the mock holds it verbatim. */
export interface Operator {
  id: string;
  /** Owning venue — operators are venue-scoped, like 01's breaking hour. */
  venueId: string;
  name: string;
  /**
   * The password that sets this operator active at a terminal. An **empty** pin
   * means the seller has *no password* — they log in by tapping their tile in the
   * grid (FrontRest behaviour). A non-empty pin is required on the keypad and also
   * authorizes a supervisor override. Hashed by the real backend; verbatim in the
   * mock.
   */
  pin: string;
  /** Inactive operators can't be selected (left-the-venue, not deleted). */
  active: boolean;
  level: OperatorLevel;
}

/**
 * Whether selecting this operator requires a password. Empty pin ⇒ no password
 * ⇒ the seller logs in directly from their grid tile; a non-empty pin must be
 * entered on the keypad. Kept in the domain so both the login UI and any future
 * backend rule agree on what "no password" means.
 */
export function hasPassword(operator: Operator): boolean {
  return operator.pin.trim() !== "";
}

/**
 * The synthetic "house" operator. Seeded as a real row (not a code sentinel) so
 * that when a venue toggles `require_operator` OFF, sales still stamp a resolvable
 * actor and audit/report foreign keys never special-case a null. Actor is
 * therefore non-nullable everywhere.
 */
export const HOUSE_OPERATOR_ID = "op_house";

/**
 * The fixed set of risky actions that require `supervisor` (ticket 02's starter
 * gated list, as amended by later tickets): voiding/returning a line, applying a
 * discount, comping a line (04), and the no-sale drawer open (08). FrontRest's
 * `price override` was retired (05 folds it into an amount discount); cutting a Z
 * is deliberately ungated (08). A hardcoded list for now — the configurable
 * per-action matrix grafts onto this exact seam later.
 */
export type GatedAction = "void" | "discount" | "comp" | "drawer_open";

/** The gated set as data, so the future config-matrix turns it into a table. */
export const GATED_ACTIONS: readonly GatedAction[] = [
  "void",
  "discount",
  "comp",
  "drawer_open",
];

/** Whether an action needs supervisor authorization (all gated ones, today). */
export function requiresSupervisor(action: GatedAction): boolean {
  return GATED_ACTIONS.includes(action);
}

/**
 * Can this level perform a gated action without a supervisor override?
 * `supervisor` passes everything; `operator` is blocked on the gated set and
 * triggers the inline supervisor-PIN prompt. Ordinary selling/tender is never
 * gated, so callers only ask this for `GatedAction`s.
 */
export function canPerform(level: OperatorLevel, action: GatedAction): boolean {
  if (level === "supervisor") return true;
  return !requiresSupervisor(action);
}
