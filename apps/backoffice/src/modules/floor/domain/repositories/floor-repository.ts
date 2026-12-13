import type { ResultAsync } from "neverthrow";
import type { RepoError } from "../../../../shared/errors";
import type {
  Zone,
  ZoneCreate,
  ZoneUpdate,
  Table,
  TableCreate,
  TableUpdate,
} from "../model/floor";

/**
 * The floor repository CONTRACT — zones and their tables. The designer reads
 * every zone and the tables in the active zone, then writes table geometry as
 * the user drags/resizes. Returns `ResultAsync`; mock and PocketBase adapters are
 * interchangeable at di/container.ts. (Layout rules — snap-to-grid, refuse to
 * delete a table mid-service — are use-case/value-object work in ticket 05, not
 * this contract.)
 */
export interface FloorRepository {
  getZones(): ResultAsync<Zone[], RepoError>;
  createZone(input: ZoneCreate): ResultAsync<Zone, RepoError>;
  updateZone(id: string, input: ZoneUpdate): ResultAsync<Zone, RepoError>;
  removeZone(id: string): ResultAsync<boolean, RepoError>;

  /** All tables, or only those in `zoneId` when given. */
  getTables(zoneId?: string): ResultAsync<Table[], RepoError>;
  createTable(input: TableCreate): ResultAsync<Table, RepoError>;
  updateTable(id: string, input: TableUpdate): ResultAsync<Table, RepoError>;
  removeTable(id: string): ResultAsync<boolean, RepoError>;
}
