// The pure, framework-free resolver behind every gated bulk op (ticket 04 §5-6).
// One function turns a STRUCTURED selector (+ a reprice change) over a catalog
// snapshot into the resolved rows — the exact effect. Both the gated action's
// `preview` (→ bulk-preview) and its `run` (→ bulk-result) call it, so "what the
// confirm shows" and "what the write commits" agree BY CONSTRUCTION. It imports
// no SDK, no Vue, no neverthrow — just the two domains it reuses.
import {
  productState,
  type Product,
  type ProductCourse,
  type ProductState,
} from "../../products/domain/model/product";
import {
  applyPriceChange,
  type PriceOp,
  type RoundMode,
} from "../../tariffs/domain/price-change";

/** The three bulk verbs. `reprice` carries a `change`; `86`/`un86` do not. */
export type BulkOp = "reprice" | "86" | "un86";

/**
 * A STRUCTURED selector — never free text (ticket 03's trust boundary). The model
 * resolves "desserts" → `{ course: "dessert" }`; the fields AND together, so an
 * empty selector matches the whole catalog (the caller decides whether that is
 * allowed). `state` reads the derived list status, not a stored column.
 */
export interface BulkSelector {
  category_id?: string;
  station_id?: string;
  course?: ProductCourse;
  state?: ProductState;
}

/**
 * The reprice change (ticket 04 §6) — reuses `price-change.ts` verbatim. `amount`
 * is a percentage for the `*_pct` ops and CENTS for the fixed ops; `round`
 * defaults to `none`. `basis` is intentionally absent: a plain catalog reprice
 * always writes the one `product.price_cents`, so it is fixed to `current`.
 */
export interface BulkChange {
  op: PriceOp;
  amount: number;
  round?: RoundMode;
}

/**
 * One resolved product in a bulk effect. For `reprice` both prices are set
 * (old→new); for `86`/`un86` only id+name (the set membership IS the effect).
 */
export interface ResolvedRow {
  id: string;
  name: string;
  old_price_cents?: number;
  new_price_cents?: number;
}

/** Whether a product matches the selector — AND across every provided field. */
export function matchesSelector(product: Product, selector: BulkSelector): boolean {
  if (selector.category_id != null && product.category_id !== selector.category_id) {
    return false;
  }
  if (selector.station_id != null && product.station_id !== selector.station_id) {
    return false;
  }
  if (selector.course != null && product.course !== selector.course) {
    return false;
  }
  if (selector.state != null && productState(product) !== selector.state) {
    return false;
  }
  return true;
}

/** The products a selector resolves to, in catalog order. */
export function selectProducts(selector: BulkSelector, catalog: Product[]): Product[] {
  return catalog.filter((p) => matchesSelector(p, selector));
}

/**
 * Resolve a bulk op to its rows — pure, deterministic over the given catalog.
 * A `reprice` maps each matched product's price through `applyPriceChange`
 * (basis fixed `current`, negatives clamped, proven rounding); `86`/`un86`
 * return the bare matched set. An empty match is a valid 0-row result, NOT an
 * error (ticket 04 §4).
 */
export function resolveBulk(
  op: BulkOp,
  selector: BulkSelector,
  catalog: Product[],
  change?: BulkChange,
): ResolvedRow[] {
  const matched = selectProducts(selector, catalog);
  if (op !== "reprice") {
    return matched.map((p) => ({ id: p.id, name: p.name }));
  }
  // A reprice with no change spec resolves to no effect — the zod schema makes
  // this unreachable from a tool call, but the resolver stays total.
  if (!change) return [];
  return matched.map((p) => ({
    id: p.id,
    name: p.name,
    old_price_cents: p.price_cents,
    new_price_cents: applyPriceChange(p.price_cents, {
      op: change.op,
      amount: change.amount,
      basis: "current",
      round: change.round ?? "none",
    }),
  }));
}
