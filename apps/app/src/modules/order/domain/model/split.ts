// Splitting a bill into independently-settled sub-tickets (FrontRest-adoption
// ticket 06). Two modes, both pure and penny-exact (parts sum to the order
// total): EVEN (N equal parts) and BY-ITEM (each line-unit assigned to a ticket
// or a shared "Compartida" bucket). Framework-free, integer cents.
import { distributeByWeight } from "./discount";
import { lineGross, type OrderLine } from "./order";

/**
 * Split `totalCents` into `n` equal parts, distributing the penny remainder
 * cent-by-cent to the **earliest** tickets (ticket 06). The parts always sum
 * exactly to the total. `n ≤ 0` yields an empty split.
 */
export function splitEven(totalCents: number, n: number): number[] {
  if (n <= 0) return [];
  const base = Math.floor(totalCents / n);
  let remainder = totalCents - base * n;
  const parts: number[] = [];
  for (let i = 0; i < n; i++) {
    parts.push(base + (remainder > 0 ? 1 : 0));
    if (remainder > 0) remainder--;
  }
  return parts;
}

/** The per-unit key an assignment map uses: `${lineKey}#${unitIndex}`. */
export function unitKey(lineKey: string, unitIndex: number): string {
  return `${lineKey}#${unitIndex}`;
}

/** The sentinel target for a unit dropped in the shared "Compartida" bucket. */
export const SHARED = "shared";

export interface ByItemSplit {
  /** Each ticket's total in cents (includes its share of the shared bucket). */
  perTicket: Record<string, number>;
  /** The pooled cost of shared units before it is spread across tickets. */
  sharedCents: number;
  /** Units not yet assigned — the "sin asignar" guard blocks cobro until 0. */
  unassignedUnits: number;
}

/**
 * Split an order by item (ticket 06): each unit of each positive line is assigned
 * — via `assignment[unitKey(lineKey, i)]` → a ticket id or `SHARED` — to a
 * sub-ticket, and shared units are split evenly across all tickets. A line's net
 * gross (post line-discount; comped lines are 0) is spread across its units, then
 * any `orderDiscountCents` is apportioned across the tickets by their share so the
 * sub-tickets sum to the ORDER total (subtotal − order discount), matching the
 * pane's total and the even split (05 §total-level: distributed proportionally).
 * Return lines (negative qty) are skipped. Unassigned units are counted, not charged.
 *
 * @param lines  the order lines.
 * @param ticketIds  the sub-tickets to split across (the "Add receipt" set).
 * @param assignment  unitKey → ticketId | SHARED.
 * @param orderDiscountCents  the order-level discount's frozen `appliedCents`
 *   (0 = none); clamped to the assigned subtotal so no ticket goes below 0.
 */
export function splitByItem(
  lines: OrderLine[],
  ticketIds: string[],
  assignment: Record<string, string>,
  orderDiscountCents = 0,
): ByItemSplit {
  const perTicket: Record<string, number> = {};
  for (const id of ticketIds) perTicket[id] = 0;
  let sharedCents = 0;
  let unassignedUnits = 0;

  for (const line of lines) {
    if (line.qty <= 0) continue; // returns aren't split by unit
    const unitCosts = splitEven(lineGross(line), line.qty);
    unitCosts.forEach((cost, i) => {
      const target = assignment[unitKey(line.key, i)];
      if (target === undefined) {
        unassignedUnits++;
      } else if (target === SHARED) {
        sharedCents += cost;
      } else if (target in perTicket) {
        perTicket[target] = (perTicket[target] ?? 0) + cost;
      } else {
        unassignedUnits++; // assigned to an unknown ticket → treat as unplaced
      }
    });
  }

  // Spread the shared bucket evenly across the tickets (earliest take remainder).
  const shares = splitEven(sharedCents, ticketIds.length);
  ticketIds.forEach((id, i) => {
    perTicket[id] = (perTicket[id] ?? 0) + (shares[i] ?? 0);
  });

  // Apportion the order-level discount across the tickets by their pre-discount
  // share, penny-exact (largest-remainder), so the sub-tickets sum to the order
  // total instead of the subtotal. Clamped to the assigned subtotal — the same
  // clamp computeTotals applies — so a ticket never drops below 0. At cobro every
  // unit is assigned (the sin-asignar guard), so this subtotal equals the pane's.
  if (orderDiscountCents > 0) {
    const weights = ticketIds.map((id) => Math.max(0, perTicket[id] ?? 0));
    const assignedSubtotal = weights.reduce((a, w) => a + w, 0);
    const effective = Math.max(0, Math.min(orderDiscountCents, assignedSubtotal));
    const discountShares = distributeByWeight(effective, weights);
    ticketIds.forEach((id, i) => {
      perTicket[id] = (perTicket[id] ?? 0) - (discountShares[i] ?? 0);
    });
  }

  return { perTicket, sharedCents, unassignedUnits };
}
