// Cash movements (FrontRest-adoption ticket 08 §6). One signed primitive — money
// in or out of the drawer with a category — emitted onto 02's audit_events
// (`cash_in`/`cash_out`), NOT a parallel log. A sangría/withdrawal is a
// `cash_out{to_safe}`; that category is the reserved seam for the deferred
// multi-terminal safe-box (§7). Framework-free, integer cents.
import type { AuditEvent, AuditEventInput } from "../../../audit/domain/model/audit-event";

/** Where a cash movement goes / comes from. `to_safe` is the safe-box seam. */
export type CashCategory = "to_safe" | "to_supplier" | "change" | "other";

/** A single cash movement the POS gathers before it is emitted as an audit event. */
export interface CashMovement {
  direction: "in" | "out";
  amountCents: number;
  category: CashCategory;
  note?: string;
  /** The active operator making the movement (02). */
  actorId: string;
}

/**
 * Map a cash movement to the audit-event shape it is persisted as (single log):
 * `in` → `cash_in`, `out` → `cash_out`, carrying the amount + structured
 * category. No movement-reason catalog (§6) — a free note covers ad-hoc cases.
 */
export function cashMovementToAudit(
  m: CashMovement,
  terminalId: string,
): AuditEventInput {
  return {
    terminalId,
    actorId: m.actorId,
    action: m.direction === "in" ? "cash_in" : "cash_out",
    amountCents: m.amountCents,
    category: m.category,
    note: m.note,
  };
}

/**
 * Sum the cash-in / cash-out totals from a slice of the audit log — the movement
 * side of the Z's expected-cash math (§4). Callers pass the events belonging to
 * the session (e.g. filtered by business day / since open).
 */
export function sumCashMovements(events: AuditEvent[]): {
  cashInCents: number;
  cashOutCents: number;
} {
  let cashInCents = 0;
  let cashOutCents = 0;
  for (const e of events) {
    if (e.action === "cash_in") cashInCents += e.amountCents ?? 0;
    else if (e.action === "cash_out") cashOutCents += e.amountCents ?? 0;
  }
  return { cashInCents, cashOutCents };
}
