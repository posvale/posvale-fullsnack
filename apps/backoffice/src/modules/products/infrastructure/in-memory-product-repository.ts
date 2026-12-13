import type { ResultAsync } from "neverthrow";
import type { RepoError } from "../../../shared/errors";
import { CollectionStore } from "../../../infrastructure/mock/collection-store";
import type { Product, ProductCreate, ProductUpdate } from "../domain/model/product";
import type { ProductRepository } from "../domain/repositories/product-repository";

/**
 * In-memory implementation of `ProductRepository` — the app's dev binding under
 * UI-first mode, and the same class the use-case / view-model tests use as their
 * fake. Records ARE domain entities here, so there is no DTO mapping; the future
 * `PbProductRepository` will map PocketBase DTOs → Product before returning.
 * Backed by a reactive `CollectionStore`, so edits persist for the session and
 * every screen reading the list stays live.
 */
export class InMemoryProductRepository implements ProductRepository {
  private readonly store: CollectionStore<Product>;

  constructor(seed: Product[]) {
    this.store = new CollectionStore<Product>("products", seed);
  }

  getAll(): ResultAsync<Product[], RepoError> {
    return this.store.list();
  }

  getById(id: string): ResultAsync<Product, RepoError> {
    return this.store.get(id);
  }

  create(input: ProductCreate): ResultAsync<Product, RepoError> {
    return this.store.create(input);
  }

  update(id: string, input: ProductUpdate): ResultAsync<Product, RepoError> {
    return this.store.update(id, input);
  }

  remove(id: string): ResultAsync<boolean, RepoError> {
    return this.store.remove(id);
  }
}
