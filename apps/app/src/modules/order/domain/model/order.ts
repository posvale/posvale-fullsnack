// The running order — the venta pane's line items and the pure rules that add,
// merge, step and remove them. Framework-free (no Vue): the `useSell` view-model
// holds these lines in a ref and calls through here, so the merge/step logic is
// unit-testable in isolation. Ports the proto's `order` array + `addLine` /
// `stepLine` / `removeLine`, extended for the value-altering acts of tickets 04
// (comp, return) and 05 (line discount) — which deliberately do NOT merge.
import { generateId } from "../../../../shared/id";
import type { LineDiscount } from "./discount";

/** One line of the order. `unit` is the resolved (post-modifier) price in cents. */
export interface OrderLine {
  /** Identity for merge/step: `productId + "|" + modLabels.join(",")`, plus a
   * uniqueness nonce for lines that must never merge (comp / return / discount). */
  key: string;
  productId: string;
  name: string;
  /** Lower-cased modifier labels, in group order (empty for a plain product). */
  mods: string[];
  /** Unit price in integer cents, tax-inclusive. Kept intact even when comped. */
  unit: number;
  /** IVA rate, integer percent. */
  tax: number;
  /** Quantity — NEGATIVE on a Return line (ticket 04), positive otherwise. */
  qty: number;
  /**
   * Ticket 04 — a comped ("invitación") line: keeps `unit` for the complementary
   * bucket + audit amount, but contributes **0** to the order total while staying
   * visible. Never merges (carries bespoke value).
   */
  comp?: boolean;
  /** Ticket 05 — a single line discount; the line no longer merges. */
  discount?: LineDiscount;
  /** Ticket 04 — the `void`-kind reason on a Return line. */
  reasonId?: string;
}

/** The identity that decides whether two adds merge: same product + same mods. */
export function lineKey(productId: string, modLabels: string[]): string {
  return productId + "|" + modLabels.join(",");
}

/** A non-merging key: the base identity plus a nonce, for comp/return/discount
 * lines that carry bespoke value and must stand on their own. */
function uniqueKey(productId: string, modLabels: string[]): string {
  return lineKey(productId, modLabels) + "|" + generateId();
}

/** The fields an add carries before it becomes a keyed, quantified line. */
export type NewLine = Omit<OrderLine, "key" | "qty">;

/** Add a product to the order — increments an identical line, else appends qty 1. */
export function addLine(lines: OrderLine[], line: NewLine): OrderLine[] {
  const key = lineKey(line.productId, line.mods);
  const idx = lines.findIndex((l) => l.key === key);
  const existing = lines[idx];
  if (existing) {
    const next = [...lines];
    next[idx] = { ...existing, qty: existing.qty + 1 };
    return next;
  }
  return [...lines, { ...line, key, qty: 1 }];
}

/** Nudge a line's quantity by `delta`, dropping it when it reaches zero. Plain
 * free draft edit (ticket 04 §1) — no reason/supervisor/audit. */
export function stepLine(
  lines: OrderLine[],
  key: string,
  delta: number,
): OrderLine[] {
  return lines
    .map((l) => (l.key === key ? { ...l, qty: l.qty + delta } : l))
    .filter((l) => l.qty > 0);
}

/** Remove a line outright, regardless of quantity. Free draft edit (ticket 04). */
export function removeLine(lines: OrderLine[], key: string): OrderLine[] {
  return lines.filter((l) => l.key !== key);
}

/**
 * The effective gross a line contributes to the total, in cents (ticket 04/05):
 * a comped line contributes **0**; otherwise `unit × qty` less any frozen line
 * discount. Return lines have a negative `qty`, so they contribute a negative
 * gross naturally. Never clamped — a discount is pre-clamped at apply time.
 */
export function lineGross(line: OrderLine): number {
  if (line.comp) return 0;
  return line.unit * line.qty - (line.discount?.appliedCents ?? 0);
}

/**
 * Comp a line (ticket 04): flag it `comp` and re-key it so no later identical add
 * merges into it. Keeps `unit`/`qty` for the complementary bucket + audit amount.
 * Supervisor gating + the `comp` audit event are the view-model's to emit.
 */
export function compLine(lines: OrderLine[], key: string): OrderLine[] {
  return lines.map((l) =>
    l.key === key
      ? { ...l, comp: true, key: uniqueKey(l.productId, l.mods) }
      : l,
  );
}

/**
 * Apply a line discount (ticket 05): freeze `discount` on the line and re-key it
 * so a discounted line never merges with an undiscounted identical one.
 * Re-tapping replaces the discount (one per line, no stacking). The supervisor
 * gate + the `discount` audit event are the view-model's to emit.
 */
export function applyLineDiscount(
  lines: OrderLine[],
  key: string,
  discount: LineDiscount,
): OrderLine[] {
  return lines.map((l) =>
    l.key === key
      ? { ...l, discount, key: uniqueKey(l.productId, l.mods) }
      : l,
  );
}

/** Clear a line's discount (ticket 05) — emits no audit event (nothing reached
 * tender). The key keeps its nonce; harmless. */
export function clearLineDiscount(lines: OrderLine[], key: string): OrderLine[] {
  return lines.map((l) =>
    l.key === key ? { ...l, discount: undefined } : l,
  );
}

/**
 * Build a Return line (ticket 04): a negative, kept-on-record line reversing a
 * committed item, carrying a `void`-kind `reasonId`. Prints as a negative line
 * and feeds the deferred returns report. Non-merging. The `return` audit event +
 * supervisor gate + closed-sale retrieval UX are out of this pure helper's scope.
 */
export function makeReturnLine(
  source: Pick<OrderLine, "productId" | "name" | "mods" | "unit" | "tax">,
  qty: number,
  reasonId: string,
): OrderLine {
  return {
    key: uniqueKey(source.productId, source.mods),
    productId: source.productId,
    name: source.name,
    mods: source.mods,
    unit: source.unit,
    tax: source.tax,
    qty: -Math.abs(qty),
    reasonId,
  };
}
