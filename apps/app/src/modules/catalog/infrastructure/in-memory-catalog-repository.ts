import { okAsync, type ResultAsync } from "neverthrow";
import type { RepoError } from "../../../shared/errors";
import type { Category } from "../domain/model/category";
import type { Product } from "../domain/model/product";
import type { CatalogRepository } from "../domain/repositories/catalog-repository";

/**
 * In-memory implementation of `CatalogRepository` — the app's dev binding under
 * UI-first mode. The catalog is read-only here, so it holds the seed arrays
 * directly rather than a mutable `CollectionStore` (that store is for collections
 * screens edit, e.g. the order/floor). Returns fresh copies so callers can't
 * mutate the seed. The future `PbCatalogRepository` will map PocketBase DTOs →
 * Category/Product before returning, behind the same contract.
 */
export class InMemoryCatalogRepository implements CatalogRepository {
  constructor(
    private readonly categories: Category[],
    private readonly products: Product[],
  ) {}

  getCategories(): ResultAsync<Category[], RepoError> {
    return okAsync([...this.categories]);
  }

  getProducts(): ResultAsync<Product[], RepoError> {
    return okAsync([...this.products]);
  }
}
