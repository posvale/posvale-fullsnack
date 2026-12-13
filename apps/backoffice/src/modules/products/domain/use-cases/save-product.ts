import { errAsync, type ResultAsync } from "neverthrow";
import { RepoError, ValidationError } from "../../../../shared/errors";
import {
  validateProductFields,
  type Product,
  type ProductFields,
} from "../model/product";
import type { ProductRepository } from "../repositories/product-repository";

/**
 * The product sheet's write use-case — the one place the "what makes a product
 * valid" rules live, ahead of any persistence. Existence of this use-case is
 * earned: it carries a real rule (validation), so it is not a pass-through over
 * the repo (reads, which carry no rule, still go straight to the repository).
 *
 * `execute` validates, trims the name, then creates (no id) or updates (id) via
 * the injected `ProductRepository` — the same contract the mock adapter satisfies
 * today and the PocketBase adapter will satisfy later, so nothing here moves when
 * the backend arrives. Errors are neverthrow `Result` values, never thrown.
 */
export class SaveProduct {
  constructor(private readonly repo: ProductRepository) {}

  execute(
    id: string | null,
    fields: ProductFields,
  ): ResultAsync<Product, RepoError> {
    const problem = validateProductFields(fields);
    if (problem) return errAsync(new ValidationError(problem));

    const clean: ProductFields = { ...fields, name: fields.name.trim() };
    return id == null ? this.repo.create(clean) : this.repo.update(id, clean);
  }
}
