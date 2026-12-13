import type { ResultAsync } from "neverthrow";
import type { RepoError } from "../../../../shared/errors";
import type { Table, Zone } from "../model/floor";

/**
 * The floor repository CONTRACT — owned by the domain, implemented by
 * infrastructure. Read-only from the terminal's side: the Sala home consumes the
 * published floor plan but never edits geometry (the backoffice floor designer
 * owns that). Both methods return `ResultAsync`, so a failed load surfaces as a
 * typed value the session view-model can toast rather than an exception. The
 * in-memory adapter (mock, today) and the future PocketBase adapter — which will
 * add SSE realtime cross-terminal table state — are interchangeable behind this
 * interface at di/container.ts.
 */
export interface FloorRepository {
  getZones(): ResultAsync<Zone[], RepoError>;
  getTables(): ResultAsync<Table[], RepoError>;
}
