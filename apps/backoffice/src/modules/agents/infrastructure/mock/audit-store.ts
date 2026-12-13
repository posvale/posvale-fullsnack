// The mock human-decision audit store + repository (schema-store pattern). Append-
// only; wired as a seam (no audit screen this build). One-line swap to the shipped
// `audit_events` adapter at di/container.ts.
import type { ResultAsync } from "neverthrow";
import type { RepoError } from "../../../../shared/errors";
import { CollectionStore } from "../../../../infrastructure/mock/collection-store";
import type { AgentAuditEvent, AgentAuditInput } from "../../domain/model/audit";
import type { AgentAuditRepository } from "../../domain/repositories/audit-repository";

export class MockAgentAuditRepository implements AgentAuditRepository {
  private readonly store = new CollectionStore<AgentAuditEvent>("agent_audit_events", []);

  record(input: AgentAuditInput): ResultAsync<AgentAuditEvent, RepoError> {
    return this.store.create(input);
  }

  list(): ResultAsync<AgentAuditEvent[], RepoError> {
    return this.store.list();
  }
}
