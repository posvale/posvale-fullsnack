// The append-only audit trail (FrontRest-adoption ticket 02, extended by 04/05/08).
// Audit is the *exceptions* log — ordinary sales/tenders are the sale record, not
// audit rows. Every risky act stamps who + why + how much here. Framework-free;
// `at`/`businessDay` are backend-stamped (mock stamps them on append).

/**
 * The closed set of audited actions. Ticket 02 seeds the selling exceptions;
 * later tickets extend it (never a parallel log):
 *   02 — line_void, discount, return, comp, drawer_open, operator_*
 *   05 — (price_override retired: a manager price-set is an amount `discount`)
 *   08 — session_open (cash session), z_cut, cash_in, cash_out
 */
export type AuditAction =
  | "line_void"
  | "discount"
  | "return"
  | "comp"
  | "drawer_open"
  | "operator_login"
  | "operator_switch"
  | "operator_logout"
  | "session_open"
  | "z_cut"
  | "cash_in"
  | "cash_out";

/** The fields an emitter provides; `at`/`businessDay`/`id` are stamped on write. */
export interface AuditEventInput {
  terminalId: string;
  /** The stamped actor — the *supervisor* on an inline override. */
  actorId: string;
  /** The active operator a supervisor authorized for, if this was an override. */
  onBehalfId?: string;
  action: AuditAction;
  reasonId?: string;
  amountCents?: number;
  /** Structured sub-type for cash movements (ticket 08): `to_safe` | `to_supplier`
   * | `change` | `other`. Kept generic on the audit shape (no parallel log). */
  category?: string;
  /** The sale / open-sale this act touched. */
  saleRef?: string;
  /** The order line this act touched. */
  lineRef?: string;
  note?: string;
}

/**
 * A persisted audit event. `at` is a backend-stamped ISO timestamp and
 * `businessDay` its derived `YYYY-MM-DD` (ticket 01) so the Z and reports filter
 * by day for free. Immutable: the store only appends.
 */
export interface AuditEvent extends AuditEventInput {
  id: string;
  at: string;
  businessDay: string;
}
