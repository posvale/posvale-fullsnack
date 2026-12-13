import { shallowRef, type Ref } from "vue";
import { okAsync, type ResultAsync } from "neverthrow";
import type { RepoError } from "../../../shared/errors";
import { generateId, now } from "../../../infrastructure/mock/ids";
import type {
  AuditEvent,
  AuditEventInput,
} from "../domain/model/audit-event";
import type { AuditRepository } from "../domain/repositories/audit-repository";

/**
 * In-memory implementation of `AuditRepository` — the app's dev binding under
 * UI-first mode. Append-only: rows live in a reactive `shallowRef` (so a future
 * audit-report screen re-renders as events land) and there is no update/delete.
 * Each append stamps `id`, the backend `at` timestamp, and the derived
 * `businessDay` (ticket 01) via the injected stamper — exactly what the real
 * PocketBase insert-only collection will do server-side.
 */
export class InMemoryAuditRepository implements AuditRepository {
  /** The live log; read `.value` in a composable to watch it grow. */
  readonly events: Ref<AuditEvent[]>;

  constructor(
    /** Derive the business day for a timestamp (closes over the breaking hour). */
    private readonly stampBusinessDay: (atIso: string) => string,
    seed: AuditEvent[] = [],
  ) {
    this.events = shallowRef<AuditEvent[]>([...seed]);
  }

  append(input: AuditEventInput): ResultAsync<AuditEvent, RepoError> {
    const at = now();
    const event: AuditEvent = {
      ...input,
      id: generateId(),
      at,
      businessDay: this.stampBusinessDay(at),
    };
    this.events.value = [...this.events.value, event];
    return okAsync({ ...event });
  }

  list(): ResultAsync<AuditEvent[], RepoError> {
    return okAsync([...this.events.value].reverse());
  }
}
