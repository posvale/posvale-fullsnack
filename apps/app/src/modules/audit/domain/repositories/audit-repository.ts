import type { ResultAsync } from "neverthrow";
import type { RepoError } from "../../../../shared/errors";
import type { AuditEvent, AuditEventInput } from "../model/audit-event";

/**
 * The audit repository CONTRACT — owned by the domain, implemented by
 * infrastructure. Append-only: there is no update or delete (an editable audit
 * trail is worthless). `append` stamps `id`/`at`/`businessDay` and returns the
 * persisted event; `list` reads the log for the (deferred) audit report. The
 * in-memory adapter (today) and the future PocketBase adapter — with an
 * insert-only collection rule — are interchangeable at di/container.ts.
 */
export interface AuditRepository {
  /** Append an event, stamping id + backend timestamp + business day. */
  append(input: AuditEventInput): ResultAsync<AuditEvent, RepoError>;
  /** The whole log, newest first. */
  list(): ResultAsync<AuditEvent[], RepoError>;
}
