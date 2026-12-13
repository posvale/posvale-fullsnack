import { ref } from "vue";
import { operatorRepository } from "../../../../di/container";
import { canPerform, type GatedAction } from "../../domain/model/operator";
import { useOperatorSession } from "./useOperatorSession";

/**
 * The reusable supervisor-PIN override gate (FrontRest-adoption 02) — the single
 * dependency every gated act reuses (T2 drawer-open, T4 comp/void, T5 discount).
 * A gated act calls `requestAuthorization(action)` and awaits an `AuthResult`:
 *
 *  - a **supervisor** (or the ungated house fallback) passes straight through,
 *    resolving `{ actorId }` with no modal;
 *  - a plain **operator** pops the PIN modal — a supervisor authorizes inline and
 *    the result carries `{ actorId: supervisor, onBehalfId: operator }`, exactly
 *    the actor/on-behalf split the audit spine records.
 *
 * A singleton so the one `<SupervisorGate>` mounted in the shell renders whatever
 * act is currently pending. The gate does NOT emit audit — the calling act does,
 * with the returned actor + its own reason/amount.
 */

export interface AuthResult {
  /** Who authorized — the supervisor on an override, else the operator. */
  actorId: string;
  /** The operator a supervisor authorized for, on an override. */
  onBehalfId?: string;
}

interface PendingGate {
  action: GatedAction;
  /** The operator the override is for (shown in the modal copy). */
  operatorName: string;
  /** The supervisor PIN being entered (bound to the modal keypad). */
  pin: string;
  error: boolean;
  resolve: (result: AuthResult | null) => void;
}

const pending = ref<PendingGate | null>(null);

export function useSupervisorGate() {
  const { activeOperator, actingOperator } = useOperatorSession();

  /**
   * Request authorization for a gated action. Resolves the actor/on-behalf, or
   * `null` if the operator cancelled the override.
   */
  function requestAuthorization(action: GatedAction): Promise<AuthResult | null> {
    const operator = activeOperator.value ?? actingOperator.value;
    if (!operator) return Promise.resolve(null);
    if (canPerform(operator.level, action)) {
      return Promise.resolve<AuthResult>({ actorId: operator.id });
    }
    return new Promise<AuthResult | null>((resolve) => {
      pending.value = {
        action,
        operatorName: operator.name,
        pin: "",
        error: false,
        resolve,
      };
    });
  }

  /** Resolve the entered PIN against the roster; complete on a supervisor. */
  async function submitPin(pin: string): Promise<void> {
    const current = pending.value;
    if (!current) return;
    const result = await operatorRepository.getByPin(pin);
    if (result.isOk() && result.value.level === "supervisor") {
      current.resolve({
        actorId: result.value.id,
        onBehalfId: activeOperator.value?.id,
      });
      pending.value = null;
      return;
    }
    flashError();
  }

  function flashError(): void {
    const current = pending.value;
    if (!current) return;
    current.error = true;
    setTimeout(() => {
      if (pending.value) {
        pending.value.pin = "";
        pending.value.error = false;
      }
    }, 460);
  }

  /** Cancel the override — the calling act gets `null` and aborts. */
  function cancel(): void {
    const current = pending.value;
    if (!current) return;
    current.resolve(null);
    pending.value = null;
  }

  return { pending, requestAuthorization, submitPin, cancel };
}
