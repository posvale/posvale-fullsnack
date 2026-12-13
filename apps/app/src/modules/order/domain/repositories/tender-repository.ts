import type { ResultAsync } from "neverthrow";
import type { RepoError } from "../../../../shared/errors";

/**
 * The tender repository CONTRACT — the numbering seam owned by the domain. Today
 * its one job is allocating the next local operation number off a mock counter;
 * this is EXACTLY where the real `POST /pos/v1/tender` drops in, bringing its
 * transactional numbering, outbox and idempotency behind the same interface. The
 * `tenderOrder` use-case validates and computes change locally (pure rules) and
 * calls here only for the number, so swapping the mock for the `Pb`/HTTP adapter
 * at di/container.ts moves nothing in the domain or presentation.
 */
export interface TenderRepository {
  /** Reserve and return the next local operation number, e.g. `B1-000418`. */
  allocateLocalNumber(): ResultAsync<string, RepoError>;
}
