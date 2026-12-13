import type { ResultAsync } from "neverthrow";
import type { RepoError } from "../../../../shared/errors";
import type { OpenSale } from "../model/open-sale";

/**
 * The held-sale repository CONTRACT (ticket 07) — the venue-wide "Ventas
 * abiertas" list of persisted, unsettled OpenSales (alias or table anchors; an
 * ephemeral `none` sale is never here until it must persist). Scoped venue-wide
 * so a tab opened at till 1 settles at till 2. Park/recover are free acts — no
 * supervisor/reason/audit. In-memory today, PocketBase later.
 */
export interface HeldSaleRepository {
  /** Every open (unsettled or partial-paid) held sale in the venue. */
  list(): ResultAsync<OpenSale[], RepoError>;
  /** One held sale by id, or `NotFoundError`. */
  get(id: string): ResultAsync<OpenSale, RepoError>;
  /** Persist a held sale (park/hold) or update a recovered one. Upsert by id. */
  save(sale: OpenSale): ResultAsync<OpenSale, RepoError>;
  /** Remove a held sale once fully settled (or discarded). */
  remove(id: string): ResultAsync<boolean, RepoError>;
}
