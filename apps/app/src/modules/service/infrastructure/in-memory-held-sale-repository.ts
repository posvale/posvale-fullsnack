import { shallowRef, type Ref } from "vue";
import { errAsync, okAsync, type ResultAsync } from "neverthrow";
import { NotFoundError, type RepoError } from "../../../shared/errors";
import type { OpenSale } from "../domain/model/open-sale";
import type { HeldSaleRepository } from "../domain/repositories/held-sale-repository";

/**
 * In-memory implementation of `HeldSaleRepository` — the app's dev binding under
 * UI-first mode. Rows live in a reactive `shallowRef` so the venue-wide "Ventas
 * abiertas" list re-renders when a tab is parked or settled. `save` upserts by
 * id. The future `PbHeldSaleRepository` maps a PocketBase `open_sales` record
 * behind the same contract.
 */
export class InMemoryHeldSaleRepository implements HeldSaleRepository {
  /** The live held sales; read `.value` in a composable. */
  readonly sales: Ref<OpenSale[]>;

  constructor(seed: OpenSale[]) {
    this.sales = shallowRef<OpenSale[]>([...seed]);
  }

  list(): ResultAsync<OpenSale[], RepoError> {
    return okAsync([...this.sales.value]);
  }

  get(id: string): ResultAsync<OpenSale, RepoError> {
    const found = this.sales.value.find((s) => s.id === id);
    return found
      ? okAsync(found)
      : errAsync(new NotFoundError("open_sales", id));
  }

  save(sale: OpenSale): ResultAsync<OpenSale, RepoError> {
    const idx = this.sales.value.findIndex((s) => s.id === sale.id);
    const next = [...this.sales.value];
    if (idx < 0) next.push(sale);
    else next[idx] = sale;
    this.sales.value = next;
    return okAsync(sale);
  }

  remove(id: string): ResultAsync<boolean, RepoError> {
    if (!this.sales.value.some((s) => s.id === id)) {
      return errAsync(new NotFoundError("open_sales", id));
    }
    this.sales.value = this.sales.value.filter((s) => s.id !== id);
    return okAsync(true);
  }
}
