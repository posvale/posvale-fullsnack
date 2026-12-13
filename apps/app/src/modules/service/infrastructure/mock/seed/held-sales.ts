import { lineKey, type OrderLine } from "../../../../order/domain/model/order";
import type { OpenSale } from "../../../domain/model/open-sale";

/** A tiny seeded held sale so the "Ventas abiertas" list has something to show. */
const barra3Order: OrderLine[] = [
  { key: lineKey("cana", []), productId: "cana", name: "Caña", mods: [], unit: 220, tax: 21, qty: 2 },
  { key: lineKey("vermut", []), productId: "vermut", name: "Vermut de grifo", mods: [], unit: 350, tax: 21, qty: 1 },
];

/**
 * Seeded held sales for UI-first mode: one aliased tab ("Barra 3") opened by Ana,
 * unsettled. Venue-wide, so it shows on any terminal's "Ventas abiertas" list.
 */
export const seedHeldSales: OpenSale[] = [
  {
    id: "os_barra3",
    anchor: { kind: "alias", name: "Barra 3" },
    order: barra3Order,
    receipts: [],
    ownerOperatorId: "op_ana",
    businessDay: "2026-07-28",
  },
];
