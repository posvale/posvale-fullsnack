// MOCK STAND-IN — generated-shape composable for `tariff_prices` (the per-product
// overrides inside a tariff), backed by the in-memory mockClient. See
// generated/modifiers/useModifiers.ts (the analogous group→options composable).
import { ref } from "vue";
import type { ResultAsync } from "neverthrow";
import { mockClient } from "../../infrastructure/mock/mock-client";
import type { RepoError } from "../../shared/errors";
import type {
  TariffPrice,
  TariffPriceCreate,
  TariffPriceUpdate,
} from "./types";

const COLLECTION = "tariff_prices";

export function useTariffPrices() {
  const items = ref<TariffPrice[]>([]);
  const loading = ref(false);
  const error = ref<string | null>(null);

  function collection() {
    return mockClient.collection<TariffPrice>(COLLECTION);
  }

  /** Load every override row into `items` (callers group by `tariff_id`). */
  async function list(): Promise<void> {
    loading.value = true;
    error.value = null;
    const result = await collection().list();
    result.match(
      (rows) => {
        items.value = rows;
      },
      (e) => {
        error.value = e.message;
      },
    );
    loading.value = false;
  }

  function get(id: string): ResultAsync<TariffPrice, RepoError> {
    return collection().get(id);
  }

  function create(data: TariffPriceCreate): ResultAsync<TariffPrice, RepoError> {
    return collection().create(data);
  }

  function update(id: string, data: TariffPriceUpdate): ResultAsync<TariffPrice, RepoError> {
    return collection().update(id, data);
  }

  function remove(id: string): ResultAsync<boolean, RepoError> {
    return collection().remove(id);
  }

  return { items, loading, error, list, get, create, update, remove };
}
