import { okAsync, type ResultAsync } from "neverthrow";
import type { RepoError } from "../../../shared/errors";
import type { Table, Zone } from "../domain/model/floor";
import type { FloorRepository } from "../domain/repositories/floor-repository";

/**
 * In-memory implementation of `FloorRepository` — the app's dev binding under
 * UI-first mode. The published floor plan is read-only here (the terminal never
 * edits geometry), so it holds the seed arrays directly and returns shallow
 * copies of each table so the session can't mutate the seed. The session owns the
 * live per-table service state on top of this snapshot. The future
 * `PbFloorRepository` will map PocketBase DTOs → Zone/Table (and stream realtime
 * updates over SSE) behind the same contract.
 */
export class InMemoryFloorRepository implements FloorRepository {
  constructor(
    private readonly zones: Zone[],
    private readonly tables: Table[],
  ) {}

  getZones(): ResultAsync<Zone[], RepoError> {
    return okAsync(this.zones.map((z) => ({ ...z })));
  }

  getTables(): ResultAsync<Table[], RepoError> {
    return okAsync(this.tables.map((t) => ({ ...t })));
  }
}
