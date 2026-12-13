import type { ResultAsync } from "neverthrow";
import type { RepoError } from "../../../../shared/errors";
import type { Operator } from "../model/operator";

/**
 * The operator repository CONTRACT — owned by the domain, implemented by
 * infrastructure. The POS reads the roster to present the operator picker and
 * resolves a PIN to set the active operator (or authorize a supervisor override).
 * Backoffice owns writes (its own seam). The in-memory adapter (today) and the
 * future PocketBase adapter are interchangeable at di/container.ts.
 */
export interface OperatorRepository {
  /** The active roster, for the POS operator picker. */
  list(): ResultAsync<Operator[], RepoError>;
  /**
   * Resolve a PIN to an active operator, or `NotFoundError`. Used both for the
   * shift-session login and the inline supervisor-PIN override.
   */
  getByPin(pin: string): ResultAsync<Operator, RepoError>;
}
