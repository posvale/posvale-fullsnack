// MOCK STAND-IN — generated-shape composable for `modifiers` (the options inside
// a group), backed by the in-memory mockClient. See
// generated/categories/useCategories.ts.
import { ref } from "vue";
import type { ResultAsync } from "neverthrow";
import { mockClient } from "../../infrastructure/mock/mock-client";
import type { RepoError } from "../../shared/errors";
import type { Modifier, ModifierCreate, ModifierUpdate } from "./types";

const COLLECTION = "modifiers";

export function useModifiers() {
  const items = ref<Modifier[]>([]);
  const loading = ref(false);
  const error = ref<string | null>(null);

  function collection() {
    return mockClient.collection<Modifier>(COLLECTION);
  }

  /** Load every modifier option into `items` (callers group by `group_id`). */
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

  function get(id: string): ResultAsync<Modifier, RepoError> {
    return collection().get(id);
  }

  function create(data: ModifierCreate): ResultAsync<Modifier, RepoError> {
    return collection().create(data);
  }

  function update(id: string, data: ModifierUpdate): ResultAsync<Modifier, RepoError> {
    return collection().update(id, data);
  }

  function remove(id: string): ResultAsync<boolean, RepoError> {
    return collection().remove(id);
  }

  return { items, loading, error, list, get, create, update, remove };
}
