import type { ResultAsync } from "neverthrow";
import type { RepoError } from "../../../../shared/errors";
import type { Product, ProductCreate, ProductUpdate } from "../model/product";

/**
 * The products repository CONTRACT — owned by the domain, implemented by
 * infrastructure. Every method returns `ResultAsync`, so fallible reads/writes
 * surface as typed values rather than exceptions. The in-memory adapter (mock,
 * today) and the future PocketBase adapter are interchangeable behind this
 * interface at di/container.ts — swapping is a one-line change there.
 */
export interface ProductRepository {
  getAll(): ResultAsync<Product[], RepoError>;
  getById(id: string): ResultAsync<Product, RepoError>;
  create(input: ProductCreate): ResultAsync<Product, RepoError>;
  update(id: string, input: ProductUpdate): ResultAsync<Product, RepoError>;
  remove(id: string): ResultAsync<boolean, RepoError>;
}
