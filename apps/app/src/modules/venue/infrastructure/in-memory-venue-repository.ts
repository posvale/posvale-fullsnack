import { okAsync, type ResultAsync } from "neverthrow";
import type { RepoError } from "../../../shared/errors";
import type { VenueSettings } from "../domain/model/venue";
import type { VenueRepository } from "../domain/repositories/venue-repository";

/**
 * In-memory implementation of `VenueRepository` — the app's dev binding under
 * UI-first mode. Holds the single venue settings row in a mutable field so a
 * backoffice edit (breaking hour, till toggles) survives within the session. The
 * future `PbVenueRepository` maps a PocketBase `venues` record behind the same
 * contract; the DI swap is one line.
 */
export class InMemoryVenueRepository implements VenueRepository {
  private settings: VenueSettings;

  constructor(seed: VenueSettings) {
    this.settings = { ...seed };
  }

  get(): ResultAsync<VenueSettings, RepoError> {
    return okAsync({ ...this.settings });
  }

  /**
   * Synchronous snapshot of the current breaking hour, in minutes — a mock-only
   * convenience (beyond the async contract) for wiring the audit business-day
   * stamper in the composition root. Reflects backoffice edits made this session.
   */
  peekBreakingMinutes(): number {
    return this.settings.breakingMinutes;
  }

  save(
    patch: Partial<Omit<VenueSettings, "id">>,
  ): ResultAsync<VenueSettings, RepoError> {
    this.settings = { ...this.settings, ...patch };
    return okAsync({ ...this.settings });
  }
}
