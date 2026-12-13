import { shallowRef, type Ref } from "vue";
import { errAsync, okAsync, type ResultAsync } from "neverthrow";
import {
  ConflictError,
  NotFoundError,
  type RepoError,
} from "../../../shared/errors";
import { generateId, now } from "../../../infrastructure/mock/ids";
import type { CashSession, ZSnapshot } from "../domain/model/cash-session";
import type {
  CashSessionRepository,
  OpenSessionInput,
} from "../domain/repositories/cash-session-repository";

/**
 * In-memory implementation of `CashSessionRepository` — the app's dev binding
 * under UI-first mode. Sessions live in a reactive `shallowRef` so the POS cash
 * surface re-renders as one opens/closes. `open` refuses a second concurrent open
 * session on a terminal (one drawer at a time); `close` freezes the Z snapshot.
 * The future `PbCashSessionRepository` maps a PocketBase record behind the same
 * contract.
 */
export class InMemoryCashSessionRepository implements CashSessionRepository {
  readonly sessions: Ref<CashSession[]>;

  constructor(seed: CashSession[]) {
    this.sessions = shallowRef<CashSession[]>([...seed]);
  }

  getOpen(terminalId: string): ResultAsync<CashSession, RepoError> {
    const found = this.sessions.value.find(
      (s) => s.terminalId === terminalId && s.status === "open",
    );
    return found
      ? okAsync({ ...found })
      : errAsync(new NotFoundError("cash_sessions", `open:${terminalId}`));
  }

  open(input: OpenSessionInput): ResultAsync<CashSession, RepoError> {
    const already = this.sessions.value.some(
      (s) => s.terminalId === input.terminalId && s.status === "open",
    );
    if (already) {
      return errAsync(
        new ConflictError("Ya hay una sesión de caja abierta en este terminal."),
      );
    }
    const session: CashSession = {
      ...input,
      id: generateId(),
      openedAt: now(),
      status: "open",
    };
    this.sessions.value = [...this.sessions.value, session];
    return okAsync({ ...session });
  }

  close(
    id: string,
    z: ZSnapshot,
    closedBy: string,
  ): ResultAsync<CashSession, RepoError> {
    const idx = this.sessions.value.findIndex((s) => s.id === id);
    if (idx < 0) return errAsync(new NotFoundError("cash_sessions", id));
    const closed: CashSession = {
      ...(this.sessions.value[idx] as CashSession),
      status: "closed",
      closedBy,
      closedAt: now(),
      z,
    };
    const next = [...this.sessions.value];
    next[idx] = closed;
    this.sessions.value = next;
    return okAsync({ ...closed });
  }

  list(): ResultAsync<CashSession[], RepoError> {
    return okAsync([...this.sessions.value].reverse());
  }
}
