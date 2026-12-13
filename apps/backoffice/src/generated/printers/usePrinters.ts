// MOCK STAND-IN — generated-shape composable for `pos_printers`, backed by the
// in-memory mockClient. See generated/categories/useCategories.ts.
import { ref } from "vue";
import type { ResultAsync } from "neverthrow";
import { mockClient } from "../../infrastructure/mock/mock-client";
import type { RepoError } from "../../shared/errors";
import type { Printer, PrinterCreate, PrinterUpdate } from "./types";

const COLLECTION = "pos_printers";

export function usePrinters() {
  const items = ref<Printer[]>([]);
  const loading = ref(false);
  const error = ref<string | null>(null);

  function collection() {
    return mockClient.collection<Printer>(COLLECTION);
  }

  /** Load every printer into `items`, sorted by name. */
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

  function get(id: string): ResultAsync<Printer, RepoError> {
    return collection().get(id);
  }

  function create(data: PrinterCreate): ResultAsync<Printer, RepoError> {
    return collection().create(data);
  }

  function update(id: string, data: PrinterUpdate): ResultAsync<Printer, RepoError> {
    return collection().update(id, data);
  }

  function remove(id: string): ResultAsync<boolean, RepoError> {
    return collection().remove(id);
  }

  return { items, loading, error, list, get, create, update, remove };
}
