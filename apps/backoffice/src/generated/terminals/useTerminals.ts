// MOCK STAND-IN — generated-shape composable for `pos_terminals`, backed by the
// in-memory mockClient. See generated/categories/useCategories.ts.
import { ref } from "vue";
import type { ResultAsync } from "neverthrow";
import { mockClient } from "../../infrastructure/mock/mock-client";
import type { RepoError } from "../../shared/errors";
import type { Terminal, TerminalCreate, TerminalUpdate } from "./types";

const COLLECTION = "pos_terminals";

export function useTerminals() {
  const items = ref<Terminal[]>([]);
  const loading = ref(false);
  const error = ref<string | null>(null);

  function collection() {
    return mockClient.collection<Terminal>(COLLECTION);
  }

  /** Load every terminal into `items`, sorted by name. */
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

  function get(id: string): ResultAsync<Terminal, RepoError> {
    return collection().get(id);
  }

  function create(data: TerminalCreate): ResultAsync<Terminal, RepoError> {
    return collection().create(data);
  }

  function update(id: string, data: TerminalUpdate): ResultAsync<Terminal, RepoError> {
    return collection().update(id, data);
  }

  function remove(id: string): ResultAsync<boolean, RepoError> {
    return collection().remove(id);
  }

  return { items, loading, error, list, get, create, update, remove };
}
