import { computed, ref } from "vue";
import {
  catalogRepository,
  floorRepository,
  heldSaleRepository,
  terminalRepository,
} from "../../../../di/container";
import { useToast } from "../../../../lib/toast";
import { router } from "../../../../router";
import type { Product } from "../../../catalog/domain/model/product";
import { lineKey, type OrderLine } from "../../../order/domain/model/order";
import type { TenderReceipt } from "../../../order/domain/model/tender";
import {
  mustPersistAsHeld,
  newDirectSale,
  type OpenSale,
  settledCents,
  toHeldSale,
} from "../../../service/domain/model/open-sale";
import {
  homeRoute,
  type TerminalConfig,
} from "../../../terminal/domain/model/terminal";
import { useOperatorSession } from "../../../operators/presentation/view-models/useOperatorSession";
import { deriveTableState, type Table, type Zone } from "../../domain/model/floor";

/**
 * A table plus the live running order it carries through a service — the runtime
 * state layered over the seed geometry. Seeded occupied/bill tables have their
 * `{ id, q }` lines expanded into keyed `OrderLine`s once at load.
 */
export interface ServiceTable extends Table {
  order: OrderLine[];
}

// ---- singleton loop state -------------------------------------------------
// Module-scoped so the Sala plan (`SalaView`), the venta screen (`useSell`) and
// the shell's back-nav all read and mutate ONE service session — that shared
// state IS the connected loop. `useServiceSession` just hands the singleton out.
//
// Ticket 07 widened this from "tables carrying orders" to "OpenSales, some
// anchored to tables": the venta screen now serves any anchor —
//   - a `table` anchor (`currentCode` → a `ServiceTable`, its order stored on the
//     table so the Sala plan stays in sync), OR
//   - a non-table anchor (`currentSale`), an `OpenSale` that is either an
//     ephemeral direct sale (`none`) or a persisted held sale (`alias`).
// At most one of `currentCode` / `currentSale` is set while the venta screen is
// up; the generalized `order` / `currentLabel` / close actions read whichever holds.

const zones = ref<Zone[]>([]);
const tables = ref<ServiceTable[]>([]);
/** The table currently being served, or `null` when serving a non-table sale. */
const currentCode = ref<string | null>(null);
/** The direct/held sale currently being served, or `null` on a table / Sala. */
const currentSale = ref<OpenSale | null>(null);
/** The venue-wide "Ventas abiertas" list of held sales (settle-anywhere). */
const heldSales = ref<OpenSale[]>([]);
/** This terminal's config — its selling mode picks the home + which doors show. */
const terminal = ref<TerminalConfig | null>(null);
/** Whether the full-screen "Ventas abiertas" list is open. */
const ventasOpen = ref(false);
/** Cached so `load()` is idempotent across the Sala/venta mounts that both call it. */
let loadPromise: Promise<void> | null = null;
/** Cached so the terminal/held-sale config loads once (App.vue drives the doors). */
let configPromise: Promise<void> | null = null;

/** The table matching the active code (route param), or `null` on a non-table sale. */
const currentTable = computed<ServiceTable | null>(
  () => tables.value.find((t) => t.code === currentCode.value) ?? null,
);

/**
 * The live order of whatever the venta screen is serving — the reference
 * `useSell` mutates. A writable computed: a table anchor writes straight back
 * onto the `ServiceTable` (keeping the Sala plan's total in sync); a non-table
 * anchor writes onto the `currentSale` OpenSale. Empty and inert on the Sala home.
 */
const order = computed<OrderLine[]>({
  get: () => currentTable.value?.order ?? currentSale.value?.order ?? [],
  set: (lines) => {
    const t = currentTable.value;
    if (t) {
      t.order = lines;
      return;
    }
    const s = currentSale.value;
    if (s) currentSale.value = { ...s, order: lines };
  },
});

/** The venta screen's header label: the table, the held-sale alias, or the
 * ephemeral direct-sale marker. Also frozen onto the printed receipt. */
const currentLabel = computed<string>(() => {
  if (currentTable.value) return `Mesa ${currentTable.value.code}`;
  const s = currentSale.value;
  if (!s) return "Venta";
  return s.anchor.kind === "alias" ? s.anchor.name : "Venta directa";
});

/** Seats at the served table (0 for a non-table sale — the pane hides "N pax"). */
const currentPax = computed<number>(() => currentTable.value?.seats ?? 0);

/** Already-settled cents on the current sale (a recovered partial-paid held sale
 * carries prior receipts); the whole-order tender charges the remainder. */
const currentSettledCents = computed<number>(() =>
  currentSale.value ? settledCents(currentSale.value) : 0,
);

/** "En espera" is offered only for a non-table sale with lines — a table is
 * already anchored to the floor, so it is never "held". */
const canHold = computed<boolean>(
  () => !currentTable.value && (currentSale.value?.order.length ?? 0) > 0,
);

/** Count for the "Ventas abiertas ·N" door badge. */
const heldCount = computed<number>(() => heldSales.value.length);

/** Expand a table's seed (`{ id, q }`) into keyed order lines off the catalog. */
function expandSeed(table: Table, byId: Map<string, Product>): OrderLine[] {
  const lines: OrderLine[] = [];
  for (const s of table.seed ?? []) {
    const p = byId.get(s.id);
    if (!p) continue;
    lines.push({
      key: lineKey(p.id, []),
      productId: p.id,
      name: p.name,
      mods: [],
      unit: p.price,
      tax: p.tax,
      qty: s.q,
    });
  }
  return lines;
}

async function doLoad(): Promise<void> {
  const { show: toast } = useToast();
  const [zonesResult, tablesResult, productsResult] = await Promise.all([
    floorRepository.getZones(),
    floorRepository.getTables(),
    catalogRepository.getProducts(),
  ]);

  const products = productsResult.match(
    (ps) => ps,
    (e) => {
      toast(e.message, "✕");
      return [] as Product[];
    },
  );
  const byId = new Map(products.map((p) => [p.id, p]));

  zonesResult.match(
    (zs) => {
      zones.value = zs;
    },
    (e) => toast(e.message, "✕"),
  );
  tablesResult.match(
    (ts) => {
      tables.value = ts.map((t) => ({ ...t, order: expandSeed(t, byId) }));
    },
    (e) => toast(e.message, "✕"),
  );
}

/** Refresh the venue-wide "Ventas abiertas" list from the repo. */
async function refreshHeldSales(): Promise<void> {
  (await heldSaleRepository.list()).match(
    (list) => {
      heldSales.value = list;
    },
    () => {
      heldSales.value = [];
    },
  );
}

/** Load the terminal config (selling mode) + the venue-wide held-sale list — the
 * data the top-bar doors read. Idempotent; App.vue calls it on boot. */
async function doLoadConfig(): Promise<void> {
  (await terminalRepository.get()).match(
    (t) => {
      terminal.value = t;
    },
    () => {},
  );
  await refreshHeldSales();
}

/** Route to the terminal's home screen (Sala for table-service/both, /venta for a
 * counter). Module-scoped so both the nav actions and close-outs share it. */
function goHome(): void {
  const mode = terminal.value?.sellingMode ?? "table-service";
  void router.push({ name: homeRoute(mode) });
}

function openVentas(): void {
  void refreshHeldSales();
  ventasOpen.value = true;
}
function closeVentas(): void {
  ventasOpen.value = false;
}

/**
 * The shared service-session view-model — the connected loop's state and the
 * Sala ↔ venta ↔ held-sale navigation that drives it. A singleton (module state
 * above), so every screen shares one session. Load the plan + config once, open a
 * table / direct sale / held sale into the venta screen, and let a tender's close
 * (or a plain back-out) re-derive or persist the sale left behind.
 */
export function useServiceSession() {
  /** Load the floor plan + expand seeded orders. Idempotent across mounts. */
  function load(): Promise<void> {
    if (!loadPromise) loadPromise = doLoad();
    return loadPromise;
  }

  /** Load the terminal config + held-sale list. Idempotent; drives the doors. */
  function loadConfig(): Promise<void> {
    if (!configPromise) configPromise = doLoadConfig();
    return configPromise;
  }

  // ---- table anchor (the original loop) -----------------------------------
  /** Tap a table on the plan → route into its venta screen, binding its order. */
  function openTable(code: string): void {
    currentSale.value = null;
    currentCode.value = code;
    void router.push({ name: "mesa", params: { code } });
  }

  /**
   * Sync the active table from the route param — for a hard load of `/mesa/:code`
   * that didn't pass through `openTable`. Called by `SellView` on mount.
   */
  function enterTable(code: string): void {
    currentSale.value = null;
    currentCode.value = code;
  }

  // ---- non-table anchors (ticket 07) --------------------------------------
  /** Ensure the venta screen has a sale to serve: keep a recovered/started one,
   * else spin up a fresh ephemeral direct sale under the active operator. */
  function ensureCurrentSale(): void {
    if (currentSale.value) return;
    const { actingOperator, businessDay } = useOperatorSession();
    currentCode.value = null;
    currentSale.value = newDirectSale(
      actingOperator.value?.id ?? "",
      businessDay.value,
    );
  }

  /** "Venta directa" door: start a fresh ephemeral direct sale and route to it. */
  function startDirectSale(): void {
    currentCode.value = null;
    currentSale.value = null;
    ensureCurrentSale();
    closeVentas();
    void router.push({ name: "venta" });
  }

  /** A hard load / plain entry to `/venta` — adopt a fresh direct sale if none is
   * being served (e.g. a `counter` terminal booting straight in). */
  function enterDirectSale(): void {
    ensureCurrentSale();
  }

  /** Recover a held sale by id (from the "Ventas abiertas" list) into the venta
   * screen — any operator may recover any tab. Route there scoped to it. */
  async function recoverHeldSale(id: string): Promise<void> {
    const { show: toast } = useToast();
    (await heldSaleRepository.get(id)).match(
      (sale) => {
        currentCode.value = null;
        currentSale.value = sale;
        closeVentas();
        void router.push({ name: "venta" });
      },
      (e) => toast(e.message, "✕"),
    );
  }

  /**
   * Record a settled sub-ticket onto the current sale (ticket 06 tie). The moment
   * an ephemeral direct sale is split and left partial-paid it can no longer be
   * ephemeral — `mustPersistAsHeld` fires and it auto-persists as a held sale
   * under an auto-assigned alias, so it survives leaving the screen and shows in
   * the venue-wide list. Table anchors track receipts on the floor, so no-op there.
   */
  function recordReceipt(rec: TenderReceipt): void {
    const s = currentSale.value;
    if (!s) return;
    const updated: OpenSale = { ...s, receipts: [...s.receipts, rec] };
    if (mustPersistAsHeld(updated)) {
      const alias =
        updated.anchor.kind === "alias"
          ? updated.anchor.name
          : `Cuenta #${rec.localNumber}`;
      const held = toHeldSale(updated, alias);
      currentSale.value = held;
      void heldSaleRepository.save(held).then(() => refreshHeldSales());
    } else {
      currentSale.value = updated;
    }
  }

  /**
   * "En espera": name-and-set-aside the current sale = open a tab (park/hold are
   * the same act). Persist it to the venue-wide list, then clear and go home.
   * A free act — no supervisor, no reason, no audit (ticket 07).
   */
  async function holdCurrentSale(name: string): Promise<void> {
    const { show: toast } = useToast();
    const s = currentSale.value;
    if (!s || s.order.length === 0) return;
    const alias =
      name.trim() ||
      (s.anchor.kind === "alias" ? s.anchor.name : "Cuenta abierta");
    const held = toHeldSale(s, alias);
    (await heldSaleRepository.save(held)).match(
      () => {
        currentSale.value = null;
        currentCode.value = null;
        void refreshHeldSales();
        goHome();
        toast(`Cuenta «${alias}» en espera`, "⏸️");
      },
      (e) => toast(e.message, "✕"),
    );
  }

  // ---- back-out / close-out (generalized over the anchor) -----------------
  /**
   * Back out WITHOUT settling. A table re-derives its state from the order left
   * behind (empty → free, first order → occupied "ahora", else unchanged). A held
   * sale saves its edits back to the venue-wide list (it persists). An ephemeral
   * direct sale is discarded. Then clear the selection and route home.
   */
  function backToSala(): void {
    const t = currentTable.value;
    if (t) {
      const { state, since } = deriveTableState(t, t.order.length);
      t.state = state;
      t.since = since;
      currentCode.value = null;
      void router.push({ name: "sala" });
      return;
    }
    const s = currentSale.value;
    if (s && s.anchor.kind === "alias") {
      void heldSaleRepository.save(s).then(() => refreshHeldSales());
    }
    currentSale.value = null;
    goHome();
  }

  /**
   * Close out a fully-settled sale. A table is freed (order cleared, back to
   * Sala). A held sale is removed from the venue-wide list (nothing outstanding).
   * An ephemeral direct sale settled in one tender simply vanishes (never
   * persisted). Then route home. The tender already allocated its local number.
   */
  function closeSale(): void {
    const { show: toast } = useToast();
    const t = currentTable.value;
    if (t) {
      const code = t.code;
      t.order = [];
      t.state = "free";
      t.since = undefined;
      currentCode.value = null;
      void router.push({ name: "sala" });
      toast(`Mesa ${code} cobrada y liberada`, "✓");
      return;
    }
    const s = currentSale.value;
    if (s && s.anchor.kind === "alias") {
      void heldSaleRepository.remove(s.id).then(() => refreshHeldSales());
    }
    currentSale.value = null;
    goHome();
  }

  return {
    // state
    zones,
    tables,
    currentTable,
    currentSale,
    order,
    currentLabel,
    currentPax,
    currentSettledCents,
    canHold,
    heldSales,
    heldCount,
    terminal,
    ventasOpen,
    // lifecycle
    load,
    loadConfig,
    // table anchor
    openTable,
    enterTable,
    // non-table anchors
    startDirectSale,
    enterDirectSale,
    recoverHeldSale,
    holdCurrentSale,
    recordReceipt,
    // ventas abiertas list
    openVentas,
    closeVentas,
    // nav / close
    backToSala,
    closeSale,
    goHome,
  };
}
