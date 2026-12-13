// The static discriminating Almacén seed (ticket 06). NOT sales-derived — stock
// is fixed numbers chosen so the exemplar flow produces exactly TWO purchase-order
// proposals and visibly SKIPS the healthy supplier:
//
//   • Cárnicas Ejemplo  — jamón low          → 1 PO   (1 line,  €135,00)
//   • Distribución Muestra — aceite + harina low → 1 PO (2 lines, €96,80 — the proto-08 story)
//   • Bodega Demo       — everything healthy → skipped (no PO)
//
// Low ⟺ `stock_level < par_level`; `order_qty = ceil(par − stock)`; line cost =
// `order_qty × last_cost_cents`. Money is integer cents.
import { seedRecord } from "../../../../../infrastructure/mock/seed/seed-record";
import type { Insumo, InsumoFields } from "../../../domain/model/insumo";
import type { Proveedor, ProveedorFields } from "../../../domain/model/proveedor";

const prov = (id: string, fields: ProveedorFields): Proveedor =>
  seedRecord("proveedores", id, fields);
const ins = (id: string, fields: InsumoFields): Insumo =>
  seedRecord("insumos", id, fields);

export const seedProveedores: Proveedor[] = [
  prov("prov_carnicas", { name: "Cárnicas Ejemplo", contact_email: "pedidos@example.com" }),
  prov("prov_vega", { name: "Distribución Muestra", contact_email: "compras@example.com" }),
  prov("prov_bodega", { name: "Bodega Demo", contact_email: "ventas@example.com" }),
];

export const seedInsumos: Insumo[] = [
  // Cárnicas Ejemplo — jamón LOW, the rest healthy.
  ins("ins_jamon", { name: "Jamón ibérico", unit: "kg", stock_level: 1.5, par_level: 4, supplier_id: "prov_carnicas", last_cost_cents: 4500 }),
  ins("ins_solomillo", { name: "Solomillo de ternera", unit: "kg", stock_level: 8, par_level: 5, supplier_id: "prov_carnicas", last_cost_cents: 3200 }),
  ins("ins_pollo", { name: "Pechuga de pollo", unit: "kg", stock_level: 12, par_level: 6, supplier_id: "prov_carnicas", last_cost_cents: 690 }),

  // Distribución Muestra — aceite + harina LOW (the €96,80 PO), sal healthy.
  ins("ins_aceite", { name: "Aceite de oliva virgen extra", unit: "L", stock_level: 3, par_level: 10, supplier_id: "prov_vega", last_cost_cents: 980 }),
  ins("ins_harina", { name: "Harina de trigo", unit: "kg", stock_level: 2, par_level: 8, supplier_id: "prov_vega", last_cost_cents: 470 }),
  ins("ins_sal", { name: "Sal marina", unit: "kg", stock_level: 20, par_level: 5, supplier_id: "prov_vega", last_cost_cents: 120 }),

  // Bodega Demo — all healthy, so the agent skips this supplier entirely.
  ins("ins_vino", { name: "Vino tinto de la casa", unit: "botella", stock_level: 40, par_level: 24, supplier_id: "prov_bodega", last_cost_cents: 350 }),
  ins("ins_agua", { name: "Agua mineral", unit: "botella", stock_level: 60, par_level: 30, supplier_id: "prov_bodega", last_cost_cents: 45 }),
  ins("ins_cafe", { name: "Café en grano", unit: "kg", stock_level: 9, par_level: 4, supplier_id: "prov_bodega", last_cost_cents: 1450 }),
];
