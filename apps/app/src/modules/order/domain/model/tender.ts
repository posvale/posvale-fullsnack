// The tender — how a running order is settled into a paid sale. Framework-free
// types shared by the `tenderOrder` use-case, its repository seam and the tender
// / ticket views. Money is integer cents throughout, matching the rest of the
// order domain; the receipt snapshot is what the printed ticket renders.
import type { OrderLine } from "./order";
import type { OrderTotals } from "./totals";

/** The two payment methods the terminal offers (proto: cash | card). A
 * configured payment-methods collection is graduated fog (ticket 06). */
export type TenderMethod = "cash" | "card";

/**
 * How a tip is decided at the tender (ticket 06): a **percent** of the payable,
 * a fixed **amount** (€), **round** = keep-the-change (cash only, un-returned
 * change → tip, forces change 0), or **payment_type** = the %% the chosen
 * payment method defines. Tip lives in the tender, per sub-ticket.
 */
export type TipMethod = "percent" | "amount" | "round" | "payment_type";

/** A resolved tip on a tender: how it was decided + the frozen cents. */
export interface Tip {
  method: TipMethod;
  amountCents: number;
}

/** What the operator hands the till: method + amount given + optional tip. */
export interface TenderInput {
  method: TenderMethod;
  /** Amount tendered, integer cents. For card this equals the total + tip. */
  givenCents: number;
  /** The tip, if any — settled in this tender (ticket 06). */
  tip?: Tip;
}

/**
 * The result of a successful tender — the local operation number allocated by the
 * numbering seam and the change to return. This is the shape the real
 * `POST /pos/v1/tender` returns once it replaces the mock counter.
 */
export interface TenderOutcome {
  /** The local operation number, e.g. `B1-000418` (NOT a fiscal invoice number). */
  localNumber: string;
  /** Change owed to the customer, integer cents (0 for card / exact cash). */
  changeCents: number;
}

/**
 * A frozen snapshot of a settled sale — everything the printed ticket needs, so
 * the receipt keeps rendering the paid order even after the pane is cleared for
 * the next round. Built by the view-model at confirm time from the order lines,
 * the totals, the tender input and the use-case outcome.
 */
export interface TenderReceipt {
  code: string;
  lines: OrderLine[];
  totals: OrderTotals;
  method: TenderMethod;
  givenCents: number;
  changeCents: number;
  localNumber: string;
  /** The tip settled with this receipt, if any (ticket 06). */
  tip?: Tip;
  /** The serving operator's name, frozen at tender confirm so a reprint shows who
   * actually served the sale — not whoever is logged in now (ticket 02). */
  server?: string;
}
