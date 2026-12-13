// The mock proveedores store + repository (schema-store pattern). Read-only this
// build. One-line swap to a PocketBase adapter at di/container.ts.
import type { ResultAsync } from "neverthrow";
import type { RepoError } from "../../../../shared/errors";
import { CollectionStore } from "../../../../infrastructure/mock/collection-store";
import type { Proveedor } from "../../domain/model/proveedor";
import type { ProveedorRepository } from "../../domain/repositories/proveedor-repository";
import { seedProveedores } from "./seed/almacen";

export class MockProveedorRepository implements ProveedorRepository {
  private readonly store = new CollectionStore<Proveedor>("proveedores", seedProveedores);

  getAll(): ResultAsync<Proveedor[], RepoError> {
    return this.store.list();
  }

  getById(id: string): ResultAsync<Proveedor, RepoError> {
    return this.store.get(id);
  }
}
