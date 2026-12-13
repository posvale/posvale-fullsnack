import type { ResultAsync } from "neverthrow";
import type { RepoError } from "../../../../shared/errors";
import type { Insumo } from "../model/insumo";

/**
 * The insumos repository CONTRACT — owned by the domain, implemented by
 * infrastructure. Read-only this build (stock is a static seed; consumption is
 * deferred). Swapping the mock for a PocketBase adapter is a one-line change at
 * di/container.ts.
 */
export interface InsumoRepository {
  getAll(): ResultAsync<Insumo[], RepoError>;
  getById(id: string): ResultAsync<Insumo, RepoError>;
}
