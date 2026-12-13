import type { ResultAsync } from "neverthrow";
import type { RepoError } from "../../../../shared/errors";
import type { Proveedor } from "../model/proveedor";

/**
 * The proveedores repository CONTRACT. Read-only this build. Swapping the mock
 * for a PocketBase adapter is a one-line change at di/container.ts.
 */
export interface ProveedorRepository {
  getAll(): ResultAsync<Proveedor[], RepoError>;
  getById(id: string): ResultAsync<Proveedor, RepoError>;
}
