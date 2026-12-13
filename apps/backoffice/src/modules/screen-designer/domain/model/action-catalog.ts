// The action catalog (posvale-sellscreen-designer, ticket 01) — the set of
// actions selectable per purpose. Each action slot (layout.ts) shows a subset,
// chosen from the catalog scoped to its parent zone's purpose; the editor's
// checklist (ticket 02) marks/unmarks them.
//
// This is a REPRESENTATIVE set, transcribed from the validated proto. The
// definitive catalog — where it comes from, whether it's bound to system
// capabilities — is map fog (Not yet specified); here it only needs to be what
// the editor can pick from. Actions carry a slug `id` (stored in a slot's
// `actions`) plus a display `label`, so the persisted layout never depends on a
// human-facing string.

import type { ActionPurpose } from "./layout";

/** One catalog entry: a stable id (what a slot stores) + its button label. */
export interface ActionDef {
  id: string;
  label: string;
}

/**
 * The selectable actions per purpose, in catalog order. A slot keeps its chosen
 * ids in this order so its buttons stay stable as they're toggled. Ids are
 * unique within a purpose (they're scoped by it), so a label like «Descuento»
 * can recur across purposes with its own id.
 */
export const ACTION_CATALOG: Record<ActionPurpose, ActionDef[]> = {
  table: [
    { id: "enviar_cocina", label: "Enviar a cocina" },
    { id: "cambiar_mesa", label: "Cambiar mesa" },
    { id: "juntar_mesas", label: "Juntar mesas" },
    { id: "dividir_cuenta", label: "Dividir cuenta" },
    { id: "comensales", label: "Comensales" },
    { id: "aparcar", label: "Aparcar" },
    { id: "descuento", label: "Descuento" },
    { id: "nota_mesa", label: "Nota de mesa" },
  ],
  ticket: [
    { id: "borrar_linea", label: "Borrar línea" },
    { id: "cantidad", label: "Cantidad" },
    { id: "descuento", label: "Descuento" },
    { id: "fraccionar", label: "Fraccionar" },
    { id: "invitar", label: "Invitar" },
    { id: "repetir", label: "Repetir" },
    { id: "modificar", label: "Modificar" },
    { id: "nota_linea", label: "Nota de línea" },
  ],
  pay: [
    { id: "pago_visa", label: "PAGO VISA" },
    { id: "efectivo_exacto", label: "Efectivo exacto" },
    { id: "cobro_rapido", label: "Cobro rápido" },
    { id: "factura", label: "Factura" },
    { id: "regalo", label: "Regalo" },
    { id: "qr_bizum", label: "QR / Bizum" },
    { id: "aparcar_cobro", label: "Aparcar cobro" },
    { id: "devolucion", label: "Devolución" },
  ],
  free: [
    { id: "abrir_cajon", label: "Abrir cajón" },
    { id: "buscar_producto", label: "Buscar producto" },
    { id: "cliente", label: "Cliente" },
    { id: "aparcar_venta", label: "Aparcar venta" },
    { id: "descuento", label: "Descuento" },
    { id: "imprimir", label: "Imprimir" },
    { id: "menu_dia", label: "Menú del día" },
    { id: "propina", label: "Propina" },
    { id: "devolucion", label: "Devolución" },
    { id: "turno", label: "Turno" },
    { id: "comensales", label: "Comensales" },
    { id: "nota", label: "Nota" },
  ],
};

/** Human label for a purpose, for the inspector's slot heading. */
export const PURPOSE_LABEL: Record<ActionPurpose, string> = {
  table: "venta y mesa",
  ticket: "ticket / línea",
  pay: "cobro",
  free: "libre",
};

/** Resolve an action id to its label within a purpose; falls back to the id. */
export function actionLabel(purpose: ActionPurpose, id: string): string {
  return ACTION_CATALOG[purpose].find((a) => a.id === id)?.label ?? id;
}

/** The chosen ids re-sorted into catalog order, dropping any unknown to the
 *  purpose — so toggling an action keeps the slot's buttons stable and valid. */
export function orderedActions(purpose: ActionPurpose, chosen: string[]): string[] {
  const set = new Set(chosen);
  return ACTION_CATALOG[purpose].filter((a) => set.has(a.id)).map((a) => a.id);
}
