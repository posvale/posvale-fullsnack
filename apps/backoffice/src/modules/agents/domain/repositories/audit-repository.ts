import type { ResultAsync } from "neverthrow";
import type { RepoError } from "../../../../shared/errors";
import type { AgentAuditEvent, AgentAuditInput } from "../model/audit";

/**
 * The human-decision audit CONTRACT (ticket 03 — audit split by actor). Append-
 * only: proposal decisions record here. Wired as a seam; no audit screen this
 * build. One-line adapter swap at di/container.ts.
 */
export interface AgentAuditRepository {
  record(input: AgentAuditInput): ResultAsync<AgentAuditEvent, RepoError>;
  list(): ResultAsync<AgentAuditEvent[], RepoError>;
}
