import { errAsync, type ResultAsync } from "neverthrow";
import { ValidationError, type RepoError } from "../../../../shared/errors";
import type { TenderInput, TenderOutcome } from "../model/tender";
import type { TenderRepository } from "../repositories/tender-repository";

/**
 * Settle an order — the first rule-bearing order use-case and the real tender
 * seam. Rules live here (framework-free, testable): the amount given must cover
 * the total, and the change is the surplus. Only the local-number allocation is
 * delegated to the repository, which is where the transactional
 * `POST /pos/v1/tender` (numbering / outbox / idempotency) lands later. Errors are
 * neverthrow values — an underpaid tender returns `ValidationError`, never throws.
 *
 * @param repo   the numbering seam (mock counter today, `/pos/v1/tender` later)
 * @param totalCents  the order grand total, integer cents
 * @param input  the operator's method + amount tendered
 */
export function tenderOrder(
  repo: TenderRepository,
  totalCents: number,
  input: TenderInput,
): ResultAsync<TenderOutcome, RepoError> {
  // The tip is settled in this tender (ticket 06), so the amount given must
  // cover total + tip and the change is the surplus over both. A redondeo
  // (keep-the-change) tip is set by the caller to `given − total` so change is 0.
  const tipCents = input.tip?.amountCents ?? 0;
  const due = totalCents + tipCents;
  if (input.givenCents < due) {
    return errAsync(
      new ValidationError("El importe entregado no cubre el total."),
    );
  }
  return repo.allocateLocalNumber().map((localNumber) => ({
    localNumber,
    changeCents: input.givenCents - due,
  }));
}
