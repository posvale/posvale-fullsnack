import { ref } from "vue";
import type { ResultAsync } from "neverthrow";
import { floorRepository } from "../../../di/container";
import type { RepoError } from "../../../shared/errors";
import type {
  Zone,
  Table,
  TableCreate,
  TableUpdate,
} from "../domain/model/floor";

/**
 * Reactive access to the floor plan — zones plus the tables in the active zone —
 * for the floor designer (ticket 05). Same codegen-shape surface as the other
 * composables: reads fill reactive state; writes return `ResultAsync` for the
 * caller to `.match`. Ticket 05 layers value-objects (snap-to-grid, layout
 * rules) + a view-model on top of the SAME `floorRepository`.
 */
export function useFloor() {
  const zones = ref<Zone[]>([]);
  const tables = ref<Table[]>([]);
  const loading = ref(false);
  const error = ref<string | null>(null);

  /** Load every zone, sorted by `sort`. */
  async function listZones(): Promise<void> {
    loading.value = true;
    error.value = null;
    const result = await floorRepository.getZones();
    result.match(
      (list) => {
        zones.value = [...list].sort((a, b) => a.sort - b.sort);
      },
      (e) => {
        error.value = e.message;
      },
    );
    loading.value = false;
  }

  /** Load the tables in a zone (or all zones when `zoneId` is omitted). */
  async function listTables(zoneId?: string): Promise<void> {
    loading.value = true;
    error.value = null;
    const result = await floorRepository.getTables(zoneId);
    result.match(
      (list) => {
        tables.value = list;
      },
      (e) => {
        error.value = e.message;
      },
    );
    loading.value = false;
  }

  function createTable(data: TableCreate): ResultAsync<Table, RepoError> {
    return floorRepository.createTable(data);
  }

  function updateTable(id: string, data: TableUpdate): ResultAsync<Table, RepoError> {
    return floorRepository.updateTable(id, data);
  }

  function removeTable(id: string): ResultAsync<boolean, RepoError> {
    return floorRepository.removeTable(id);
  }

  return {
    zones,
    tables,
    loading,
    error,
    listZones,
    listTables,
    createTable,
    updateTable,
    removeTable,
  };
}
