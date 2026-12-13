// The `ctx` the actions read — the ONLY way a framework-free action reaches the
// outside world (ticket 04 §8). It carries the rule-bearing write use-case, the
// two product reads, and the injected id→name reference maps for categorías /
// estaciones ("referenced, not written" — ticket 03). Actions never import the
// di container, so they stay unit-testable with a stub ctx and bind identically
// under the ScriptedDriver and the real ClaudeDriver.
import type { ResultAsync } from "neverthrow";
import type { RepoError } from "../../../shared/errors";
import type {
  Product,
  ProductFields,
} from "../../products/domain/model/product";
import type { SaveProduct } from "../../products/domain/use-cases/save-product";
import type { ProductRepository } from "../../products/domain/repositories/product-repository";

/**
 * The action context. `saveProduct` is the rule-bearing write seam (validate →
 * create/update) shared with the product sheet; `getById` / `getAll` are the
 * repo reads (no rule); the two maps let an action resolve and validate a
 * category/station id without a wasted read round-trip.
 */
export interface CatalogContext {
  saveProduct: (
    id: string | null,
    fields: ProductFields,
  ) => ResultAsync<Product, RepoError>;
  getById: (id: string) => ResultAsync<Product, RepoError>;
  getAll: () => ResultAsync<Product[], RepoError>;
  categoryNames: ReadonlyMap<string, string>;
  stationNames: ReadonlyMap<string, string>;
}

/**
 * Wire a `CatalogContext` from di pieces + the reference maps. The driver (real
 * or scripted) calls this once; the maps are read near-static from the mock, so
 * pass freshly-built ones whenever categorías/estaciones change (ticket 04's
 * "reference-map freshness" open item).
 */
export function catalogContextFrom(deps: {
  saveProduct: SaveProduct;
  productRepository: ProductRepository;
  categoryNames: ReadonlyMap<string, string>;
  stationNames: ReadonlyMap<string, string>;
}): CatalogContext {
  return {
    saveProduct: (id, fields) => deps.saveProduct.execute(id, fields),
    getById: (id) => deps.productRepository.getById(id),
    getAll: () => deps.productRepository.getAll(),
    categoryNames: deps.categoryNames,
    stationNames: deps.stationNames,
  };
}
