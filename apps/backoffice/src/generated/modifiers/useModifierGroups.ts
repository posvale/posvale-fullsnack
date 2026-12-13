// MOCK STAND-IN — generated-shape composable for `modifier_groups`, backed by the
// in-memory mockClient. See generated/categories/useCategories.ts.
import { ref } from "vue";
import type { ResultAsync } from "neverthrow";
import { mockClient } from "../../infrastructure/mock/mock-client";
import type { RepoError } from "../../shared/errors";
import type {
  ModifierGroup,
  ModifierGroupCreate,
  ModifierGroupUpdate,
} from "./types";

const COLLECTION = "modifier_groups";

export function useModifierGroups() {
  const items = ref<ModifierGroup[]>([]);
  const loading = ref(false);
  const error = ref<string | null>(null);

  function collection() {
    return mockClient.collection<ModifierGroup>(COLLECTION);
  }

  /** Load every modifier group into `items`, sorted by name. */
  async function list(): Promise<void> {
    loading.value = true;
    error.value = null;
    const result = await collection().list();
    result.match(
      (rows) => {
        items.value = [...rows].sort((a, b) => a.name.localeCompare(b.name, "es"));
      },
      (e) => {
        error.value = e.message;
      },
    );
    loading.value = false;
  }

  function get(id: string): ResultAsync<ModifierGroup, RepoError> {
    return collection().get(id);
  }

  function create(data: ModifierGroupCreate): ResultAsync<ModifierGroup, RepoError> {
    return collection().create(data);
  }

  function update(id: string, data: ModifierGroupUpdate): ResultAsync<ModifierGroup, RepoError> {
    return collection().update(id, data);
  }

  function remove(id: string): ResultAsync<boolean, RepoError> {
    return collection().remove(id);
  }

  return { items, loading, error, list, get, create, update, remove };
}
