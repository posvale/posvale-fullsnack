import type { ResultAsync } from "neverthrow";
import type { RepoError } from "../../../../shared/errors";
import type { TerminalConfig } from "../model/terminal";

/**
 * The terminal-config repository CONTRACT. The POS reads *this* terminal's config
 * (selling mode, and later series/station) to pick its home + doors; backoffice
 * owns writes. `get` returns the active terminal. In-memory today, PocketBase
 * later, swapped at di/container.ts.
 */
export interface TerminalRepository {
  get(): ResultAsync<TerminalConfig, RepoError>;
}
