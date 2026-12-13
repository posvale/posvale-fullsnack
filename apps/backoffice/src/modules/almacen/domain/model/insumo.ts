// The Insumo (stock item) domain entity — the exemplar Almacén slice (ticket 06).
// The one number that drives the whole exemplar is `par_level`: it is BOTH the
// reorder trigger (low ⟺ `stock_level < par_level`) AND the order-up-to target
// (`order_qty = par_level − stock_level`). No consumption/escandallo model here —
// stock is a static seeded number (sales-derived depletion is deferred). One
// supplier per insumo (`supplier_id`). Money is integer cents. Framework-free;
// PocketBase snake_case so the real adapter returns identical keys.
import type { SystemFields } from "../../../../infrastructure/mock/collection-store";

/** The editable columns of an insumo — the six fields of ticket 06. */
export interface InsumoFields {
  name: string;
  /** Free label — "kg", "L", "botella", "unidad" (no unit-conversion model). */
  unit: string;
  /** Current on-hand quantity; fractional (2.5 kg). */
  stock_level: number;
  /** The single trigger-and-target number: reorder when stock dips below it,
   *  order back up to it. */
  par_level: number;
  /** Ref → `proveedores`; exactly one supplier per insumo. */
  supplier_id: string;
  /** Last known unit cost in integer CÉNTIMOS (used to cost a PO line). */
  last_cost_cents: number;
}

/** A persisted insumo: fields plus PocketBase system fields. */
export interface Insumo extends InsumoFields, SystemFields {
  collectionName: "insumos";
}

/** Low ⟺ on-hand has dipped below par (the reorder trigger). */
export function isLow(insumo: Insumo): boolean {
  return insumo.stock_level < insumo.par_level;
}

/** How much to order to bring a low insumo back up to par (order-up-to target).
 *  Rounded up to a whole unit and clamped ≥ 0 so a healthy insumo never orders. */
export function orderQty(insumo: Insumo): number {
  return Math.max(0, Math.ceil(insumo.par_level - insumo.stock_level));
}
