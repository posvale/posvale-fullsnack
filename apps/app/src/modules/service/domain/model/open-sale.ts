// The OpenSale — the one primitive table service, open tabs and parked sales all
// collapse onto (FrontRest-adoption ticket 07). An OpenSale is an unsettled order
// persisted under an anchor; the anchor's kind is the only thing that differs
// between a table, a held sale (alias) and an ephemeral direct sale. Framework-
// free, integer cents.
import { generateId } from "../../../../shared/id";
import type { OrderLine } from "../../../order/domain/model/order";
import type { TenderReceipt } from "../../../order/domain/model/tender";
import { computeTotals } from "../../../order/domain/model/totals";

/**
 * Where an OpenSale is anchored:
 *  - `table` — floor geometry (today's ServiceTable; the order migrates from
 *    "property of Table" to "the OpenSale the table points at");
 *  - `alias` — a free-text name = a **held sale** (open-tab AND park/hold unified:
 *    naming and setting a sale aside are the same act);
 *  - `none` — an **ephemeral** direct sale, never persisted if it settles in one
 *    tender.
 */
export type SaleAnchor =
  | { kind: "table"; code: string }
  | { kind: "alias"; name: string }
  | { kind: "none" };

/** An unsettled order under an anchor — the "check" (ticket 07). */
export interface OpenSale {
  id: string;
  anchor: SaleAnchor;
  /** The running order (04/05 shape). */
  order: OrderLine[];
  /** Settled sub-tickets (06); an OpenSale can sit partial-paid. */
  receipts: TenderReceipt[];
  /** The creator, from 02's shift-session active operator. Any operator recovers. */
  ownerOperatorId: string;
  /** Stamped from 01. */
  businessDay: string;
}

/** Start an ephemeral direct sale (anchor `none`) — held only in the VM until it
 * settles in one tender or is split (then it must persist, see below). */
export function newDirectSale(
  ownerOperatorId: string,
  businessDay: string,
): OpenSale {
  return {
    id: generateId(),
    anchor: { kind: "none" },
    order: [],
    receipts: [],
    ownerOperatorId,
    businessDay,
  };
}

/** Total already settled across an OpenSale's sub-tickets, in cents. */
export function settledCents(sale: OpenSale): number {
  return sale.receipts.reduce((sum, r) => sum + r.totals.total, 0);
}

/** What's still owed on an OpenSale: its order total less what's been settled. */
export function outstandingCents(sale: OpenSale): number {
  return computeTotals(sale.order).total - settledCents(sale);
}

/** Fully settled once nothing is outstanding (and at least one receipt exists). */
export function isFullySettled(sale: OpenSale): boolean {
  return sale.receipts.length > 0 && outstandingCents(sale) <= 0;
}

/** Partial-paid: some sub-tickets settled, but money still outstanding. */
export function isPartialPaid(sale: OpenSale): boolean {
  return sale.receipts.length > 0 && outstandingCents(sale) > 0;
}

/**
 * Partial-paid forces persistence (ties 06): the instant an ephemeral direct sale
 * is split and NOT fully settled it can no longer be ephemeral and must become a
 * held sale. Tables/aliases already persist, so this only fires for `none`.
 */
export function mustPersistAsHeld(sale: OpenSale): boolean {
  return sale.anchor.kind === "none" && isPartialPaid(sale);
}

/** Promote an ephemeral sale to a held sale under a free-text alias (auto-assign
 * or prompt). The order/receipts/owner carry over unchanged. */
export function toHeldSale(sale: OpenSale, name: string): OpenSale {
  return { ...sale, anchor: { kind: "alias", name } };
}
