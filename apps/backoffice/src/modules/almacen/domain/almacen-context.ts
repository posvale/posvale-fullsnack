// The `ctx` the Almacén actions read — the ONLY way these framework-free actions
// reach the outside world (mirrors `CatalogContext`). Actions never import the di
// container, so they stay unit-testable with a stub ctx and bind identically under
// the deterministic interpreter and any future server driver.
import type { ResultAsync } from "neverthrow";
import type { RepoError } from "../../../shared/errors";
import type { Insumo } from "./model/insumo";
import type { Proveedor } from "./model/proveedor";
import type {
  PurchaseOrder,
  PurchaseOrderFields,
} from "./model/purchase-order";
import type { InsumoRepository } from "./repositories/insumo-repository";
import type { ProveedorRepository } from "./repositories/proveedor-repository";
import type { PurchaseOrderRepository } from "./repositories/purchase-order-repository";

/** The Almacén action context — reads for insumos/proveedores + the one PO write. */
export interface AlmacenContext {
  listInsumos: () => ResultAsync<Insumo[], RepoError>;
  getInsumo: (id: string) => ResultAsync<Insumo, RepoError>;
  listProveedores: () => ResultAsync<Proveedor[], RepoError>;
  getProveedor: (id: string) => ResultAsync<Proveedor, RepoError>;
  createPurchaseOrder: (
    fields: PurchaseOrderFields,
  ) => ResultAsync<PurchaseOrder, RepoError>;
}

/** Wire an `AlmacenContext` from di repositories. */
export function almacenContextFrom(deps: {
  insumoRepository: InsumoRepository;
  proveedorRepository: ProveedorRepository;
  purchaseOrderRepository: PurchaseOrderRepository;
}): AlmacenContext {
  return {
    listInsumos: () => deps.insumoRepository.getAll(),
    getInsumo: (id) => deps.insumoRepository.getById(id),
    listProveedores: () => deps.proveedorRepository.getAll(),
    getProveedor: (id) => deps.proveedorRepository.getById(id),
    createPurchaseOrder: (fields) => deps.purchaseOrderRepository.create(fields),
  };
}
