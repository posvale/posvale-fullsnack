import { computed, ref, shallowRef } from "vue";
import {
  cashSessionRepository,
  heldSaleRepository,
  venueRepository,
} from "../../../../di/container";
import { euro } from "../../../../lib/money";
import { useToast } from "../../../../lib/toast";
import { useServiceSession } from "../../../floor/presentation/view-models/useServiceSession";
import { useOperatorSession } from "../../../operators/presentation/view-models/useOperatorSession";
import { useSupervisorGate } from "../../../operators/presentation/view-models/useSupervisorGate";
import { computeTotals } from "../../../order/domain/model/totals";
import {
  outstandingCents,
  type OpenSale,
} from "../../../service/domain/model/open-sale";
import type { CashCategory } from "../../domain/model/cash-movement";
import {
  buildZSnapshot,
  expectedCash,
  floatWithdrawal,
  type CashSession,
  type DenominationCounts,
} from "../../domain/model/cash-session";

/**
 * The POS cash surface (FrontRest-adoption ticket 08) — the operate-at-till half
 * of end-of-shift cash control: open the drawer, sell only while it's open, record
 * a cash movement, pop the drawer no-sale (supervisor-gated), and cut a Z with a
 * declared denomination count + variance. A singleton (module-scoped state,
 * mirroring `useOperatorSession`/`useServiceSession`) so the shell chip, the caja
 * menu, the movement sheet and the Z screen all read and mutate ONE open session.
 *
 * The behaviour is already decided (ticket 08's ten decisions) and the domain math
 * lives headless under `cash/domain` — this view-model only wires it to pixels:
 *   - expected cash is CASH-ONLY (`float + cash receipts + cash_in − cash_out`);
 *   - a Z closes the session and, per §9, keeps a float (remainder → `cash_out{to_safe}`)
 *     that pre-fills the next explicit one-tap open ("save opening balance");
 *   - session_open / z_cut / cash_in / cash_out / drawer_open emit onto 02's audit
 *     spine via `useOperatorSession().emitAudit` — no parallel log.
 *
 * Mock seam: receipts aren't persisted (the tender repo only allocates numbers), so
 * the drawer's cash intake is tallied live here — `recordCashReceipt` is called by
 * `useSell` on a cash tender. The real backend replaces the tally with a query.
 */

// ---- singleton state ------------------------------------------------------
/** The terminal's currently-open drawer, or `null` when closed (selling blocked). */
const session = shallowRef<CashSession | null>(null);
/** Venue config the POS reads (backoffice-define, apply-at-POS): §10 + §9. */
const venueId = ref("");
const standardFloatCents = ref(10000);
const blindCount = ref(false);
const showZToOperator = ref(true);
/** Live drawer intake since open — the mock stand-in for persisted cash receipts. */
const cashReceiptsCents = ref(0);
/** Card/bizum takings since open — info-only on the Z (§4), never in the drawer. */
const cardReceiptsCents = ref(0);
/** Running cash-movement tallies since open (the `cash_in`/`cash_out` side of §4). */
const movementInCents = ref(0);
const movementOutCents = ref(0);
/** The keep-amount carried out of the last Z; pre-fills the next open (§9). */
const carriedFloatCents = ref<number | null>(null);
/** Held sales snapshot for the Z's open-tabs acknowledge panel (§5). */
const heldSales = ref<OpenSale[]>([]);

// Overlay coordination — singletons like `useSupervisorGate.pending`, so the one
// caja menu / movement sheet / Z screen mounted in the shell open from anywhere.
const menuOpen = ref(false);
const movementOpen = ref(false);
const zOpen = ref(false);

let loadPromise: Promise<void> | null = null;

// ---- derived --------------------------------------------------------------
/** Whether a drawer is open — the gate the sell loop reads (§9). */
const isOpen = computed(() => session.value !== null);

/**
 * Expected cash in the drawer (§4) — CASH ONLY. Card/bizum never enter here; they
 * ride the Z report as info-only. `0` when the drawer is closed.
 */
const expectedCents = computed(() =>
  session.value
    ? expectedCash({
        openingFloatCents: session.value.openingFloatCents,
        cashReceiptsCents: cashReceiptsCents.value,
        cashInCents: movementInCents.value,
        cashOutCents: movementOutCents.value,
      })
    : 0,
);

/** The pre-filled keep-amount the next open confirms: carried float else standard. */
const nextFloatCents = computed(
  () => carriedFloatCents.value ?? standardFloatCents.value,
);

/**
 * Open / partial-paid tables + venue-wide held sales still standing (§5) — surfaced
 * and acknowledged at Z, never a block. Open tables read the live floor session;
 * held sales are refreshed from the venue-wide repo when the Z screen opens.
 */
const openTabs = computed(() => {
  const { tables } = useServiceSession();
  const openTables = tables.value.filter((t) => t.order.length > 0);
  const tableCents = openTables.reduce(
    (sum, t) => sum + computeTotals(t.order).total,
    0,
  );
  const heldCents = heldSales.value.reduce(
    (sum, h) => sum + outstandingCents(h),
    0,
  );
  return {
    tableCount: openTables.length,
    heldCount: heldSales.value.length,
    outstandingCents: tableCents + heldCents,
    isEmpty: openTables.length === 0 && heldSales.value.length === 0,
  };
});

// ---- actions --------------------------------------------------------------
async function doLoad(): Promise<void> {
  const { terminalId } = useOperatorSession();
  (await cashSessionRepository.getOpen(terminalId.value)).match(
    (s) => {
      session.value = s;
    },
    // NotFoundError = the drawer is closed; selling is blocked until an open.
    () => {
      session.value = null;
    },
  );
  (await venueRepository.get()).match(
    (v) => {
      venueId.value = v.id;
      standardFloatCents.value = v.standardFloatCents;
      blindCount.value = v.blindCount;
      showZToOperator.value = v.showZToOperator;
    },
    () => {},
  );
}

/** Load the open session + venue cash config. Idempotent; call after operators load. */
function load(): Promise<void> {
  if (!loadPromise) loadPromise = doLoad();
  return loadPromise;
}

/** Refresh the venue-wide held-sale list for the Z open-tabs panel (§5). */
async function refreshOpenTabs(): Promise<void> {
  (await heldSaleRepository.list()).match(
    (list) => {
      heldSales.value = list;
    },
    () => {
      heldSales.value = [];
    },
  );
}

/**
 * Open the drawer (§9) — one explicit tap confirming the pre-filled float. Resets
 * the live tallies and stamps `session_open` on the audit spine.
 */
async function openSession(floatCents: number): Promise<void> {
  const { show: toast } = useToast();
  const { terminalId, actingOperator, businessDay, emitAudit } =
    useOperatorSession();
  const actor = actingOperator.value;
  if (!actor) return;
  const res = await cashSessionRepository.open({
    terminalId: terminalId.value,
    venueId: venueId.value,
    openedBy: actor.id,
    businessDay: businessDay.value,
    openingFloatCents: floatCents,
  });
  res.match(
    (s) => {
      session.value = s;
      cashReceiptsCents.value = 0;
      cardReceiptsCents.value = 0;
      movementInCents.value = 0;
      movementOutCents.value = 0;
      carriedFloatCents.value = null;
      void emitAudit({
        actorId: actor.id,
        action: "session_open",
        amountCents: floatCents,
      });
      toast(`Caja abierta · fondo ${euro(floatCents)}`, "🔓");
      menuOpen.value = false;
    },
    (e) => toast(e.message, "✕"),
  );
}

/**
 * Tally cash that entered the drawer on a cash tender (the mock stand-in for a
 * persisted receipt) — `net = given − change`, what physically stays in the till.
 */
function recordCashReceipt(netCents: number): void {
  if (session.value) cashReceiptsCents.value += netCents;
}

/** Tally a card/bizum tender — info-only on the Z's takings summary (§4). */
function recordCardReceipt(cents: number): void {
  if (session.value) cardReceiptsCents.value += cents;
}

/**
 * Record a signed cash movement (§6) — one primitive emitted as `cash_in`/`cash_out`
 * onto the audit spine, no parallel log. A sangría is a `cash_out{to_safe}`.
 */
async function recordMovement(m: {
  direction: "in" | "out";
  amountCents: number;
  category: CashCategory;
  note?: string;
}): Promise<void> {
  const { show: toast } = useToast();
  const { actingOperator, emitAudit } = useOperatorSession();
  const actor = actingOperator.value;
  if (!actor || m.amountCents <= 0) return;
  await emitAudit({
    actorId: actor.id,
    action: m.direction === "in" ? "cash_in" : "cash_out",
    amountCents: m.amountCents,
    category: m.category,
    note: m.note,
  });
  if (m.direction === "in") movementInCents.value += m.amountCents;
  else movementOutCents.value += m.amountCents;
  toast(
    `${m.direction === "in" ? "Entrada" : "Salida"} de caja · ${euro(m.amountCents)}`,
    "💶",
  );
  movementOpen.value = false;
}

/**
 * No-sale drawer open (§6) — supervisor-gated (reuses T1's `drawer_open` gate) and
 * stamped as a `drawer_open` audit event. Returns whether it went through.
 */
async function openDrawerNoSale(): Promise<boolean> {
  const { show: toast } = useToast();
  const { emitAudit } = useOperatorSession();
  const gate = useSupervisorGate();
  // Close the menu first so the supervisor gate isn't overlaid by it.
  menuOpen.value = false;
  const auth = await gate.requestAuthorization("drawer_open");
  if (!auth) return false;
  await emitAudit({
    actorId: auth.actorId,
    onBehalfId: auth.onBehalfId,
    action: "drawer_open",
  });
  toast("Cajón abierto (sin venta)", "🗄️");
  return true;
}

/**
 * Cut the Z (§3/§8/§9) — freeze the declared denomination count against expected,
 * close the session, keep the chosen float and withdraw the remainder as a
 * `cash_out{to_safe}`. Cutting a Z is UNGATED (routine end-of-shift, §10). The
 * kept float carries into the next explicit open (mid-service Z = cut + reopen).
 */
async function cutZ(input: {
  denoms: DenominationCounts;
  keepCents: number;
}): Promise<void> {
  const s = session.value;
  if (!s) return;
  const { show: toast } = useToast();
  const { actingOperator, emitAudit } = useOperatorSession();
  const actor = actingOperator.value;
  if (!actor) return;
  const z = buildZSnapshot(input.denoms, expectedCents.value);
  const res = await cashSessionRepository.close(s.id, z, actor.id);
  res.match(
    () => {
      const varianceLabel =
        z.varianceCents === 0
          ? "cuadra"
          : (z.varianceCents > 0 ? "sobran " : "faltan ") +
            euro(Math.abs(z.varianceCents));
      void emitAudit({
        actorId: actor.id,
        action: "z_cut",
        amountCents: z.declaredCents,
        note: `Declarado ${euro(z.declaredCents)} · esperado ${euro(z.expectedCents)} · ${varianceLabel}`,
      });
      const withdrawal = floatWithdrawal(z.declaredCents, input.keepCents);
      if (withdrawal > 0) {
        void emitAudit({
          actorId: actor.id,
          action: "cash_out",
          amountCents: withdrawal,
          category: "to_safe",
          note: "Retirada al cerrar (guardar saldo de apertura)",
        });
      }
      carriedFloatCents.value = input.keepCents;
      session.value = null;
      zOpen.value = false;
      toast(`Z cortada · ${varianceLabel}`, "✅");
    },
    (e) => toast(e.message, "✕"),
  );
}

// ---- overlay openers ------------------------------------------------------
function openMenu(): void {
  menuOpen.value = true;
}
function closeMenu(): void {
  menuOpen.value = false;
}
function openMovement(): void {
  menuOpen.value = false;
  movementOpen.value = true;
}
function closeMovement(): void {
  movementOpen.value = false;
}
async function openZ(): Promise<void> {
  await refreshOpenTabs();
  menuOpen.value = false;
  zOpen.value = true;
}
function closeZ(): void {
  zOpen.value = false;
}

export function useCashSession() {
  return {
    // state
    session,
    isOpen,
    expectedCents,
    openingFloatCents: computed(() => session.value?.openingFloatCents ?? 0),
    cashReceiptsCents,
    cardReceiptsCents,
    movementInCents,
    movementOutCents,
    standardFloatCents,
    blindCount,
    showZToOperator,
    nextFloatCents,
    openTabs,
    // overlay flags
    menuOpen,
    movementOpen,
    zOpen,
    // lifecycle
    load,
    refreshOpenTabs,
    // acts
    openSession,
    recordCashReceipt,
    recordCardReceipt,
    recordMovement,
    openDrawerNoSale,
    cutZ,
    // overlay control
    openMenu,
    closeMenu,
    openMovement,
    closeMovement,
    openZ,
    closeZ,
  };
}
