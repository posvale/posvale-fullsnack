import { okAsync, type ResultAsync } from "neverthrow";
import type { RepoError } from "../../../shared/errors";
import type { Reason, ReasonKind } from "../domain/model/reason";
import type { ReasonRepository } from "../domain/repositories/reason-repository";

/**
 * In-memory implementation of `ReasonRepository` — the app's dev binding under
 * UI-first mode. Read-only at the till (backoffice owns the catalog). Returns
 * active reasons in `sort` order so the POS picker renders them directly. The
 * future `PbReasonRepository` maps a PocketBase `reasons` record behind the same
 * contract.
 */
export class InMemoryReasonRepository implements ReasonRepository {
  constructor(private readonly reasons: Reason[]) {}

  private active(): Reason[] {
    return this.reasons
      .filter((r) => r.active)
      .sort((a, b) => a.sort - b.sort)
      .map((r) => ({ ...r }));
  }

  list(): ResultAsync<Reason[], RepoError> {
    return okAsync(this.active());
  }

  listByKind(kind: ReasonKind): ResultAsync<Reason[], RepoError> {
    return okAsync(this.active().filter((r) => r.kind === kind));
  }
}
