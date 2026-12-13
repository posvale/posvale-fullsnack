// MOCK STAND-IN — hand-written to the shape `uaikit generate` emits for a flat
// CRUD module (mirrors apps/app/src/generated/contacts/useContacts.ts), but
// backed by the in-memory mockClient instead of PocketBase, and neverthrow
// instead of try/catch (the mock-layer convention). When the generator runs
// against the real backend it overwrites this file behind the identical
// signature — `items/loading/error` + `list/get/create/update/remove`.
import { ref } from "vue";
import type { ResultAsync } from "neverthrow";
import { mockClient } from "../../infrastructure/mock/mock-client";
import type { RepoError } from "../../shared/errors";
import type { Category, CategoryCreate, CategoryUpdate } from "./types";

const COLLECTION = "pos_categories";

export function useCategories() {
  const items = ref<Category[]>([]);
  const loading = ref(false);
  const error = ref<string | null>(null);

  function collection() {
    return mockClient.collection<Category>(COLLECTION);
  }

  /** Load every category into `items`, in touch-grid order. */
  async function list(): Promise<void> {
    loading.value = true;
    error.value = null;
    const result = await collection().list();
    result.match(
      (rows) => {
        items.value = [...rows].sort((a, b) => a.sort - b.sort);
      },
      (e) => {
        error.value = e.message;
      },
    );
    loading.value = false;
  }

  function get(id: string): ResultAsync<Category, RepoError> {
    return collection().get(id);
  }

  function create(data: CategoryCreate): ResultAsync<Category, RepoError> {
    return collection().create(data);
  }

  function update(id: string, data: CategoryUpdate): ResultAsync<Category, RepoError> {
    return collection().update(id, data);
  }

  function remove(id: string): ResultAsync<boolean, RepoError> {
    return collection().remove(id);
  }

  return { items, loading, error, list, get, create, update, remove };
}
