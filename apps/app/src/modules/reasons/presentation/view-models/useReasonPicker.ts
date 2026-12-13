import { ref } from "vue";
import { reasonRepository } from "../../../../di/container";
import type { Reason, ReasonKind } from "../../domain/model/reason";

/**
 * The reason-picker primitive (FrontRest-adoption 02) — pick a `reason` of a
 * given kind (discount / void / waste) from the seeded catalog. Reused by every
 * act that needs a why (T4 comp/void, T5 discount). Presentational only: it just
 * selects a catalog row and hands it back; the calling act records it on audit.
 *
 * A singleton so the one `<ReasonPicker>` mounted in the shell serves whichever
 * act is pending. `pick(kind)` loads the kind-filtered catalog then resolves the
 * chosen `Reason`, or `null` if cancelled.
 */

interface PendingPick {
  kind: ReasonKind;
  reasons: Reason[];
  selectedId: string | null;
  resolve: (reason: Reason | null) => void;
}

const pending = ref<PendingPick | null>(null);

export function useReasonPicker() {
  /** Open the picker for a kind; resolves the chosen reason or `null`. */
  async function pick(kind: ReasonKind): Promise<Reason | null> {
    const result = await reasonRepository.listByKind(kind);
    if (result.isErr()) return null;
    return new Promise<Reason | null>((resolve) => {
      pending.value = {
        kind,
        reasons: result.value,
        selectedId: null,
        resolve,
      };
    });
  }

  function select(id: string): void {
    if (pending.value) pending.value.selectedId = id;
  }

  function confirm(): void {
    const current = pending.value;
    if (!current || !current.selectedId) return;
    const reason =
      current.reasons.find((r) => r.id === current.selectedId) ?? null;
    current.resolve(reason);
    pending.value = null;
  }

  function cancel(): void {
    const current = pending.value;
    if (!current) return;
    current.resolve(null);
    pending.value = null;
  }

  return { pending, pick, select, confirm, cancel };
}
