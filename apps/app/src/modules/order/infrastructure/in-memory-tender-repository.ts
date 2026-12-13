import { okAsync, type ResultAsync } from "neverthrow";
import type { RepoError } from "../../../shared/errors";
import type { TenderRepository } from "../domain/repositories/tender-repository";

/**
 * In-memory `TenderRepository` — the mock numbering source under UI-first mode. A
 * plain in-process counter formatted `B1-NNNNNN`, seeded so the first tender is
 * `B1-000418` (the proto's number) and each subsequent sale increments. This is a
 * stand-in for the server's transactional numbering; the real `PbTenderRepository`
 * will POST `/pos/v1/tender` and return the number the backend reserves. Numbers
 * reset on reload — acceptable for the mock, guaranteed unique by the server later.
 */
export class InMemoryTenderRepository implements TenderRepository {
  private next: number;

  constructor(start = 418) {
    this.next = start;
  }

  allocateLocalNumber(): ResultAsync<string, RepoError> {
    const n = this.next++;
    return okAsync("B1-" + String(n).padStart(6, "0"));
  }
}
