// The Proveedor (supplier) domain entity — the exemplar Almacén slice (ticket
// 06). Deliberately thin: one supplier per insumo (the `supplier_id` ref lives on
// the insumo), so a proveedor is just a name + a contact address the eventual PO
// would be sent to. Framework-free (no Vue/neverthrow/infra); PocketBase
// snake_case so the real adapter returns identical keys.
import type { SystemFields } from "../../../../infrastructure/mock/collection-store";

/** The editable columns of a proveedor. */
export interface ProveedorFields {
  name: string;
  contact_email: string;
}

/** A persisted proveedor: fields plus PocketBase system fields. */
export interface Proveedor extends ProveedorFields, SystemFields {
  collectionName: "proveedores";
}
