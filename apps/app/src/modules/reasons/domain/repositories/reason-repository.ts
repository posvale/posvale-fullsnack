import type { ResultAsync } from "neverthrow";
import type { RepoError } from "../../../../shared/errors";
import type { Reason, ReasonKind } from "../model/reason";

/**
 * The reason repository CONTRACT — owned by the domain, implemented by
 * infrastructure. The POS asks for the reasons of a given kind when a gated act
 * needs one (a discount picks a `discount` reason, a Return a `void` reason);
 * backoffice owns writes. Results are active reasons in `sort` order.
 */
export interface ReasonRepository {
  /** Every active reason, in `sort` order. */
  list(): ResultAsync<Reason[], RepoError>;
  /** Active reasons of one kind, in `sort` order — the POS picker query. */
  listByKind(kind: ReasonKind): ResultAsync<Reason[], RepoError>;
}
