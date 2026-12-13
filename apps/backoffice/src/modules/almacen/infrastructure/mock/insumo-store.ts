// The mock insumos store + repository — the `schema-store` / product-store
// pattern (reactive `CollectionStore` + a PB-shaped `ResultAsync` repository).
// Read-only this build. Swapping to a live PocketBase adapter is a one-line change
// at di/container.ts.
import type { ResultAsync } from "neverthrow";
import type { RepoError } from "../../../../shared/errors";
import { CollectionStore } from "../../../../infrastructure/mock/collection-store";
import type { Insumo } from "../../domain/model/insumo";
import type { InsumoRepository } from "../../domain/repositories/insumo-repository";
import { seedInsumos } from "./seed/almacen";

export class MockInsumoRepository implements InsumoRepository {
  private readonly store = new CollectionStore<Insumo>("insumos", seedInsumos);

  getAll(): ResultAsync<Insumo[], RepoError> {
    return this.store.list();
  }

  getById(id: string): ResultAsync<Insumo, RepoError> {
    return this.store.get(id);
  }
}
