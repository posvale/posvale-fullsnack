// The PurchaseOrder domain entity — the write the exemplar Almacén flow proposes
// (ticket 06). Born `pending`; Aplicar creates the record and does NOT touch
// `stock_level` (ordered ≠ received — bumping stock would make the next run lie).
// Lines are EMBEDDED (one PO per proveedor). Money is integer cents. PO fulfilment
// (send, status beyond `pending`) is deferred. Framework-free; PocketBase
// snake_case.
import type { SystemFields } from "../../../../infrastructure/mock/collection-store";

/** One embedded order line: how much of an insumo, at what unit cost. */
export interface PurchaseOrderLine {
  insumo_id: string;
  qty: number;
  unit_cost_cents: number;
}

/** The editable columns of a purchase order. */
export interface PurchaseOrderFields {
  supplier_id: string;
  /** Born pending; no further lifecycle this build (fulfilment deferred). */
  status: "pending";
  lines: PurchaseOrderLine[];
  total_cents: number;
  created_at: string;
}

/** A persisted purchase order: fields plus PocketBase system fields. */
export interface PurchaseOrder extends PurchaseOrderFields, SystemFields {
  collectionName: "purchase_orders";
}

/** Sum a PO's lines to its integer-cents total. */
export function lineTotalCents(lines: PurchaseOrderLine[]): number {
  return lines.reduce((sum, l) => sum + l.qty * l.unit_cost_cents, 0);
}
