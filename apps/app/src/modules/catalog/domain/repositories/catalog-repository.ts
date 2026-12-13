import type { ResultAsync } from "neverthrow";
import type { RepoError } from "../../../../shared/errors";
import type { Category } from "../model/category";
import type { Product } from "../model/product";

/**
 * The catalog repository CONTRACT — owned by the domain, implemented by
 * infrastructure. Read-only: the venta grid consumes the carta but never edits
 * it (the backoffice owns catalog writes). Both methods return `ResultAsync`, so
 * a failed load surfaces as a typed value the view-model can toast rather than an
 * exception. The in-memory adapter (mock, today) and the future PocketBase
 * adapter are interchangeable behind this interface at di/container.ts.
 */
export interface CatalogRepository {
  getCategories(): ResultAsync<Category[], RepoError>;
  getProducts(): ResultAsync<Product[], RepoError>;
}
