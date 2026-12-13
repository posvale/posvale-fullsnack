import type { ResultAsync } from "neverthrow";
import type { RepoError } from "../../../../shared/errors";
import type { VenueSettings } from "../model/venue";

/**
 * The venue-settings repository CONTRACT — owned by the domain, implemented by
 * infrastructure. The backoffice edits these; the POS reads them to know the
 * breaking hour and the till toggles. `get` returns the active venue's settings;
 * `save` patches them (backoffice-define). The in-memory adapter (today) and the
 * future PocketBase adapter are interchangeable behind this interface at
 * di/container.ts.
 */
export interface VenueRepository {
  get(): ResultAsync<VenueSettings, RepoError>;
  save(
    patch: Partial<Omit<VenueSettings, "id">>,
  ): ResultAsync<VenueSettings, RepoError>;
}
