import { okAsync, type ResultAsync } from "neverthrow";
import type { RepoError } from "../../../shared/errors";
import type { TerminalConfig } from "../domain/model/terminal";
import type { TerminalRepository } from "../domain/repositories/terminal-repository";

/**
 * In-memory implementation of `TerminalRepository` — the app's dev binding under
 * UI-first mode. Holds the single terminal config. The future
 * `PbTerminalRepository` maps a PocketBase `pos_terminals` record behind the same
 * contract.
 */
export class InMemoryTerminalRepository implements TerminalRepository {
  constructor(private readonly config: TerminalConfig) {}

  get(): ResultAsync<TerminalConfig, RepoError> {
    return okAsync({ ...this.config });
  }
}
