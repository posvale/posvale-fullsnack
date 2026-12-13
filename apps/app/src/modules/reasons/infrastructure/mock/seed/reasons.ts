import type { Reason } from "../../../domain/model/reason";

/**
 * The seeded reason catalog for UI-first mode — a spread across the three kinds
 * so the POS pickers and the backoffice kind-filtered CRUD both have data:
 * discount reasons (a fixed % staff discount, a modifiable "Varios", the amount
 * reason the "set price to X" flow binds to per ticket 05), void reasons for
 * Returns, and waste reasons (definable now, no POS trigger yet).
 */
export const seedReasons: Reason[] = [
  { id: "rs_personal", label: "Personal", kind: "discount", active: true, sort: 1, valueType: "percent", value: 20, modifiable: false },
  { id: "rs_menudia", label: "Menú del día", kind: "discount", active: true, sort: 2, valueType: "amount", value: 500, modifiable: false },
  { id: "rs_varios", label: "Varios", kind: "discount", active: true, sort: 3, valueType: "percent", value: 10, modifiable: true },
  { id: "rs_precio", label: "Ajuste de precio", kind: "discount", active: true, sort: 4, valueType: "amount", value: 0, modifiable: true },

  { id: "rs_devolucion", label: "Devolución", kind: "void", active: true, sort: 1, affectsStock: false },
  { id: "rs_error", label: "Error de comanda", kind: "void", active: true, sort: 2, affectsStock: false },

  { id: "rs_frio", label: "Frío", kind: "waste", active: true, sort: 1, affectsStock: true },
  { id: "rs_defectuoso", label: "Defectuoso", kind: "waste", active: true, sort: 2, affectsStock: true },
];
