import { computed, ref } from "vue";
import {
  auditRepository,
  operatorRepository,
  terminalRepository,
  venueRepository,
} from "../../../../di/container";
import type { AuditEventInput } from "../../../audit/domain/model/audit-event";
import { businessDay } from "../../../venue/domain/model/venue";
import {
  hasPassword,
  HOUSE_OPERATOR_ID,
  type Operator,
} from "../../domain/model/operator";

/**
 * The operator shift-session — who is logged in at this terminal, plus the
 * business day the terminal displays and the reusable audit emitter. A singleton
 * (module-scoped state below, mirroring `useServiceSession`) so the login screen,
 * the topbar strip, the supervisor gate and every gated act read and mutate ONE
 * active operator.
 *
 * FrontRest-adoption 01 (business day, display-only), 02 (operator identity +
 * audit spine). Selling itself is never audited — only the exceptions are — so
 * the ordinary sell loop doesn't touch this beyond reading `actingOperator`.
 */

// ---- singleton state ------------------------------------------------------
const roster = ref<Operator[]>([]);
const activeOperator = ref<Operator | null>(null);
/** Per-venue `require_operator`: selling is gated on a login when true. */
const requireOperator = ref(true);
/** The derived business day the terminal only displays (never a timestamp). */
const businessDayLabel = ref("");
/** This terminal's id, stamped on every audit event. */
const terminalId = ref("");
/** The operator being switched away from, so the next login logs a switch. */
let switchingFrom: Operator | null = null;
let loadPromise: Promise<void> | null = null;

/** The synthetic house operator, the ungated fallback when login isn't required. */
const houseOperator = computed<Operator | null>(
  () => roster.value.find((o) => o.id === HOUSE_OPERATOR_ID) ?? null,
);

/** Whether the login screen must block the app (login required, none active). */
const requireLogin = computed(
  () => requireOperator.value && activeOperator.value === null,
);

/**
 * The operator to stamp on an act right now: the logged-in one, or — when a venue
 * runs without required login — the house fallback. `null` only in the transient
 * moment before the login screen resolves.
 */
const actingOperator = computed<Operator | null>(
  () => activeOperator.value ?? (requireOperator.value ? null : houseOperator.value),
);

async function doLoad(): Promise<void> {
  const [operatorsResult, venueResult, terminalResult] = await Promise.all([
    operatorRepository.list(),
    venueRepository.get(),
    terminalRepository.get(),
  ]);

  operatorsResult.match(
    (list) => {
      roster.value = list;
    },
    () => {},
  );
  venueResult.match(
    (venue) => {
      requireOperator.value = venue.requireOperator;
      businessDayLabel.value = businessDay(new Date(), venue.breakingMinutes);
    },
    () => {},
  );
  terminalResult.match(
    (terminal) => {
      terminalId.value = terminal.id;
    },
    () => {},
  );
}

export function useOperatorSession() {
  /** Load the roster + venue settings + terminal id. Idempotent across mounts. */
  function load(): Promise<void> {
    if (!loadPromise) loadPromise = doLoad();
    return loadPromise;
  }

  /**
   * Append an audit event, stamping this terminal (id + `at` + business day are
   * filled by the repo). The reusable emitter every gated act (comp, discount,
   * drawer-open, …) calls with the actor/on-behalf the supervisor gate returned.
   */
  function emitAudit(input: Omit<AuditEventInput, "terminalId">) {
    return auditRepository.append({ terminalId: terminalId.value, ...input });
  }

  /** Set the active operator + record login vs switch on the audit spine. */
  function finishLogin(operator: Operator): void {
    const from = switchingFrom;
    activeOperator.value = operator;
    if (from && from.id !== operator.id) {
      void emitAudit({
        actorId: operator.id,
        onBehalfId: from.id,
        action: "operator_switch",
        note: `${from.name} → ${operator.name}`,
      });
    } else {
      void emitAudit({
        actorId: operator.id,
        action: "operator_login",
        note: operator.name,
      });
    }
    switchingFrom = null;
  }

  /**
   * Log in by password (the keypad path). `expectedId` constrains the match to a
   * pre-selected seller tile so typing another seller's password there fails
   * rather than logging the wrong person in. Returns whether a login happened.
   */
  async function loginByPin(pin: string, expectedId?: string): Promise<boolean> {
    const result = await operatorRepository.getByPin(pin);
    if (result.isErr()) return false;
    if (expectedId && result.value.id !== expectedId) return false;
    finishLogin(result.value);
    return true;
  }

  /** Log in by tapping a grid tile — only valid for a passwordless seller. */
  function loginById(id: string): boolean {
    const operator = roster.value.find((o) => o.id === id && o.active);
    if (!operator || hasPassword(operator)) return false;
    finishLogin(operator);
    return true;
  }

  /** Fast switch: drop to the login pad keeping the shift open; the next login
   * records an `operator_switch` from this operator. */
  function switchOperator(): void {
    switchingFrom = activeOperator.value;
    activeOperator.value = null;
  }

  /** End the shift for the active operator (idle timeout or explicit log-out). */
  function logout(): void {
    const operator = activeOperator.value;
    if (operator) {
      void emitAudit({
        actorId: operator.id,
        action: "operator_logout",
        note: operator.name,
      });
    }
    switchingFrom = null;
    activeOperator.value = null;
  }

  return {
    roster,
    activeOperator,
    requireOperator,
    requireLogin,
    actingOperator,
    houseOperator,
    businessDay: businessDayLabel,
    terminalId,
    load,
    loginByPin,
    loginById,
    switchOperator,
    logout,
    emitAudit,
  };
}
