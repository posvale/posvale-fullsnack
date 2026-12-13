// MOCK STAND-IN — generated-shape composable for the `product_modifier_groups`
// join (which groups are attached to a product, and in what order). Backed by the
// in-memory mockClient. The product sheet (ticket 04) reads/writes this to manage
// a product's modifier groups. See generated/categories/useCategories.ts.
import { ref } from "vue";
import type { ResultAsync } from "neverthrow";
import { mockClient } from "../../infrastructure/mock/mock-client";
import type { RepoError } from "../../shared/errors";
import type {
  ProductModifierGroup,
  ProductModifierGroupCreate,
  ProductModifierGroupUpdate,
} from "./types";

const COLLECTION = "product_modifier_groups";

export function useProductModifierGroups() {
  const items = ref<ProductModifierGroup[]>([]);
  const loading = ref(false);
  const error = ref<string | null>(null);

  function collection() {
    return mockClient.collection<ProductModifierGroup>(COLLECTION);
  }

  /** Load the joins for one product, ordered, or every join when omitted. */
  async function list(productId?: string): Promise<void> {
    loading.value = true;
    error.value = null;
    const result = await collection().list();
    result.match(
      (rows) => {
        const scoped = productId ? rows.filter((r) => r.product_id === productId) : rows;
        items.value = [...scoped].sort((a, b) => a.sort - b.sort);
      },
      (e) => {
        error.value = e.message;
      },
    );
    loading.value = false;
  }

  function get(id: string): ResultAsync<ProductModifierGroup, RepoError> {
    return collection().get(id);
  }

  function create(data: ProductModifierGroupCreate): ResultAsync<ProductModifierGroup, RepoError> {
    return collection().create(data);
  }

  function update(id: string, data: ProductModifierGroupUpdate): ResultAsync<ProductModifierGroup, RepoError> {
    return collection().update(id, data);
  }

  function remove(id: string): ResultAsync<boolean, RepoError> {
    return collection().remove(id);
  }

  return { items, loading, error, list, get, create, update, remove };
}
