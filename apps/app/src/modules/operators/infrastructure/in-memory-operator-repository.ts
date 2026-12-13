import { errAsync, okAsync, type ResultAsync } from "neverthrow";
import { NotFoundError, type RepoError } from "../../../shared/errors";
import type { Operator } from "../domain/model/operator";
import type { OperatorRepository } from "../domain/repositories/operator-repository";

/**
 * In-memory implementation of `OperatorRepository` — the app's dev binding under
 * UI-first mode. Read-only at the till (backoffice owns the roster), so it holds
 * the seed array directly. `getByPin` only resolves *active* operators. The
 * future `PbOperatorRepository` maps a PocketBase `operators` record behind the
 * same contract.
 */
export class InMemoryOperatorRepository implements OperatorRepository {
  constructor(private readonly operators: Operator[]) {}

  list(): ResultAsync<Operator[], RepoError> {
    return okAsync(this.operators.filter((o) => o.active).map((o) => ({ ...o })));
  }

  getByPin(pin: string): ResultAsync<Operator, RepoError> {
    // Never resolve on an empty pin: passwordless sellers log in by tile, not by
    // PIN, so an empty keypad entry must not silently match them.
    const found = this.operators.find(
      (o) => o.active && o.pin !== "" && o.pin === pin,
    );
    return found
      ? okAsync({ ...found })
      : errAsync(new NotFoundError("operators", `pin:${pin}`));
  }
}
