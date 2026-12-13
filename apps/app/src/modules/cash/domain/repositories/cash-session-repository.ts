import type { ResultAsync } from "neverthrow";
import type { RepoError } from "../../../../shared/errors";
import type { CashSession, ZSnapshot } from "../model/cash-session";

/** The fields needed to open a session; the rest are stamped by the repository. */
export type OpenSessionInput = Pick<
  CashSession,
  "terminalId" | "venueId" | "openedBy" | "businessDay" | "openingFloatCents"
>;

/**
 * The cash-session repository CONTRACT (ticket 08). One open session per terminal;
 * `getOpen` returns it (or `NotFoundError` when the drawer is closed — selling
 * requires an open session, §9). `open` starts one; `close` cuts the Z, freezing
 * the snapshot. `list` feeds the (deferred) arqueo report. In-memory today,
 * PocketBase later.
 */
export interface CashSessionRepository {
  /** The terminal's currently-open session, or `NotFoundError`. */
  getOpen(terminalId: string): ResultAsync<CashSession, RepoError>;
  /** Open a session (explicit one-tap, §9). */
  open(input: OpenSessionInput): ResultAsync<CashSession, RepoError>;
  /** Cut the Z: close the session and freeze its snapshot. */
  close(
    id: string,
    z: ZSnapshot,
    closedBy: string,
  ): ResultAsync<CashSession, RepoError>;
  /** Every session, newest first (arqueo history). */
  list(): ResultAsync<CashSession[], RepoError>;
}
