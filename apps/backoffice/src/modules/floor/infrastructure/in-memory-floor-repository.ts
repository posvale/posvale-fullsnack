import type { ResultAsync } from "neverthrow";
import type { RepoError } from "../../../shared/errors";
import { CollectionStore } from "../../../infrastructure/mock/collection-store";
import type {
  Zone,
  ZoneCreate,
  ZoneUpdate,
  Table,
  TableCreate,
  TableUpdate,
} from "../domain/model/floor";
import type { FloorRepository } from "../domain/repositories/floor-repository";

/**
 * In-memory implementation of `FloorRepository` — two reactive stores (zones,
 * tables) seeded from the proto floor geometry. Table edits (drag, resize, add,
 * delete) persist for the session, so the designer round-trips with no backend.
 * The future PocketBase adapter maps DTOs → Zone/Table behind the same contract.
 */
export class InMemoryFloorRepository implements FloorRepository {
  private readonly zones: CollectionStore<Zone>;
  private readonly tables: CollectionStore<Table>;

  constructor(zoneSeed: Zone[], tableSeed: Table[]) {
    this.zones = new CollectionStore<Zone>("pos_zones", zoneSeed);
    this.tables = new CollectionStore<Table>("pos_tables", tableSeed);
  }

  getZones(): ResultAsync<Zone[], RepoError> {
    return this.zones.list();
  }
  createZone(input: ZoneCreate): ResultAsync<Zone, RepoError> {
    return this.zones.create(input);
  }
  updateZone(id: string, input: ZoneUpdate): ResultAsync<Zone, RepoError> {
    return this.zones.update(id, input);
  }
  removeZone(id: string): ResultAsync<boolean, RepoError> {
    return this.zones.remove(id);
  }

  getTables(zoneId?: string): ResultAsync<Table[], RepoError> {
    return this.tables
      .list()
      .map((all) => (zoneId ? all.filter((t) => t.zone_id === zoneId) : all));
  }
  createTable(input: TableCreate): ResultAsync<Table, RepoError> {
    return this.tables.create(input);
  }
  updateTable(id: string, input: TableUpdate): ResultAsync<Table, RepoError> {
    return this.tables.update(id, input);
  }
  removeTable(id: string): ResultAsync<boolean, RepoError> {
    return this.tables.remove(id);
  }
}
