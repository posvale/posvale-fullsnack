import { computed, ref, type Ref } from "vue";
import {
  catalogRepository,
  reasonRepository,
  tenderRepository,
} from "../../../../di/container";
import { useToast } from "../../../../lib/toast";
import { useCashSession } from "../../../cash/presentation/view-models/useCashSession";
import { useOperatorSession } from "../../../operators/presentation/view-models/useOperatorSession";
import type { Category } from "../../../catalog/domain/model/category";
import {
  computeModifier,
  defaultSelection,
  formatsChosen,
  type ModifierSelection,
  type Product,
} from "../../../catalog/domain/model/product";
import type {
  Discount,
  OrderDiscount,
} from "../../../order/domain/model/discount";
import {
  addLine,
  applyLineDiscount,
  clearLineDiscount,
  compLine,
  lineGross,
  removeLine,
  stepLine,
  type OrderLine,
} from "../../../order/domain/model/order";
import type { DiscountReason } from "../../../reasons/domain/model/reason";
import {
  SHARED,
  splitByItem,
  splitEven,
  unitKey,
} from "../../../order/domain/model/split";
import { resolveTip } from "../../../order/domain/model/tip";
import type {
  TenderMethod,
  TenderReceipt,
  Tip,
  TipMethod,
} from "../../../order/domain/model/tender";
import { computeTotals } from "../../../order/domain/model/totals";
import { tenderOrder } from "../../../order/domain/use-cases/tender-order";

/**
 * The cash quick-amounts for a total, in cents: the exact total, every round
 * 5/10/20/50/100 € note that covers it, and the total ceiled to a whole euro;
 * deduped, ascending, capped at eight. Ports the proto's `quickCash`
 * (sell-tender-terminal.html:754).
 */
function quickCash(totalCents: number): number[] {
  const set = new Set<number>([totalCents]);
  for (const note of [500, 1000, 2000, 5000, 10000]) {
    if (note >= totalCents) set.add(note);
  }
  set.add(Math.ceil(totalCents / 100) * 100);
  return [...set].sort((a, b) => a - b).slice(0, 8);
}

/**
 * The venta screen's view-model — the add / step / modifier / tender flows the
 * thin `SellView` binds to. Reads the carta through the injected
 * `catalogRepository` (neverthrow: a failed load toasts rather than throws);
 * every order mutation runs through the pure `order.ts` rules so the merge/step
 * logic stays testable outside Vue. The modifier sheet is UI state here over an
 * immutable catalog entry; tender + ticket layer on top of the same `totals`.
 *
 * The order itself is NOT owned here — it is the live order of the table being
 * served, handed in by `useServiceSession` so building a pedido writes straight
 * back onto the floor plan. Closing the ticket (Cerrar mesa) delegates to the
 * session too; this view-model only knows the venta mechanics.
 *
 * @param getCode  reactive source of the sale's header label (a table code, a
 *   held-sale alias, or "Venta directa") — frozen onto the printed receipt.
 * @param order  the served sale's live order ref (the session's writable view).
 * @param onCloseTable  close-out — frees the table / clears the sale and goes home.
 * @param onReceipt  a settled sub-ticket, handed to the session so a split direct
 *   sale auto-persists as a held sale (ticket 06 → 07). Omitted = ignore.
 * @param settledCents  cents already settled on a recovered sale, so the
 *   whole-order tender charges only the remaining outstanding. Omitted = 0.
 */
export function useSell(opts: {
  getCode: () => string;
  order: Ref<OrderLine[]>;
  onCloseTable: () => void;
  onReceipt?: (rec: TenderReceipt) => void;
  settledCents?: () => number;
}) {
  const { show: toast } = useToast();
  // The open-session gate (ticket 08 §9): selling requires an open drawer.
  const cash = useCashSession();
  // Who is serving — stamped (frozen) onto each printed receipt (ticket 02).
  const { actingOperator } = useOperatorSession();

  const categories = ref<Category[]>([]);
  const products = ref<Product[]>([]);
  const activeCat = ref<string>("");
  const order = opts.order;
  const activeCode = computed(opts.getCode);

  // The discount reasons the sheet lists (ticket 05) + the single order-level
  // discount, frozen at apply time and fed into the totals.
  const discountReasons = ref<DiscountReason[]>([]);
  const orderDiscount = ref<OrderDiscount | null>(null);

  /** Load the carta + the discount reasons, and default the rail to the first
   * category. */
  async function load(): Promise<void> {
    (await catalogRepository.getCategories()).match(
      (cs) => {
        categories.value = cs;
        const first = cs[0];
        if (!activeCat.value && first) activeCat.value = first.id;
      },
      (e) => toast(e.message, "✕"),
    );
    (await catalogRepository.getProducts()).match(
      (ps) => {
        products.value = ps;
      },
      (e) => toast(e.message, "✕"),
    );
    (await reasonRepository.listByKind("discount")).match(
      (rs) => {
        discountReasons.value = rs as DiscountReason[];
      },
      (e) => toast(e.message, "✕"),
    );
  }

  /** Resolve a discount reason's label for the pane's attributed sub-rows. */
  function reasonLabel(id: string): string {
    return discountReasons.value.find((r) => r.id === id)?.label ?? "Descuento";
  }

  /** Categories with their product counts for the rail badge. */
  const railItems = computed(() =>
    categories.value.map((c) => ({
      ...c,
      count: products.value.filter((p) => p.cat === c.id).length,
    })),
  );

  /** The tiles for the selected category. */
  const visibleProducts = computed(() =>
    products.value.filter((p) => p.cat === activeCat.value),
  );

  const totals = computed(() =>
    computeTotals(order.value, orderDiscount.value ?? undefined),
  );
  const isEmpty = computed(() => order.value.length === 0);

  /** The order sum BEFORE any order-level discount (post line-discounts, comp = 0)
   * — the "Subtotal" the pane shows above the order-discount row, and the gross the
   * order discount reduces. */
  const subtotal = computed(() =>
    order.value.reduce((sum, l) => sum + lineGross(l), 0),
  );

  function selectCategory(id: string): void {
    activeCat.value = id;
  }

  // ---- modifier sheet state -------------------------------------------------
  const modProduct = ref<Product | null>(null);
  const modSelection = ref<ModifierSelection>({ radio: {}, checks: {} });

  /** Live price + labels for the open sheet (base × factor + Σ delta). */
  const modPreview = computed(() =>
    modProduct.value
      ? computeModifier(modProduct.value, modSelection.value)
      : { price: 0, labels: [] },
  );

  /**
   * Whether the sheet can commit (ticket 03): a format group must be tapped
   * before "Añadir" enables, because format prices differ materially and there's
   * no silent pre-pick. Ordinary products (no format group) are satisfied at once.
   */
  const canConfirmModifiers = computed(() =>
    modProduct.value ? formatsChosen(modProduct.value, modSelection.value) : false,
  );

  /** Tap a tile: no open drawer blocks the sale, 86'd toasts, a modifier product
   * opens the sheet, else add. */
  function tapProduct(p: Product): void {
    if (!cash.isOpen.value) {
      toast("Abre la caja para vender", "🔒");
      return;
    }
    if (p.out) {
      toast(`${p.name} está 86 hoy`, "✕");
      return;
    }
    if (p.mods?.length) {
      openModifiers(p);
      return;
    }
    order.value = addLine(order.value, {
      productId: p.id,
      name: p.name,
      mods: [],
      unit: p.price,
      tax: p.tax,
    });
  }

  function openModifiers(p: Product): void {
    modProduct.value = p;
    modSelection.value = defaultSelection(p);
  }

  function closeModifiers(): void {
    modProduct.value = null;
  }

  function setRadio(groupId: string, optId: string): void {
    modSelection.value = {
      ...modSelection.value,
      radio: { ...modSelection.value.radio, [groupId]: optId },
    };
  }

  function toggleCheck(optId: string): void {
    modSelection.value = {
      ...modSelection.value,
      checks: {
        ...modSelection.value.checks,
        [optId]: !modSelection.value.checks[optId],
      },
    };
  }

  function confirmModifiers(): void {
    if (!modProduct.value) return;
    // A format group must be tapped first (ticket 03) — the sheet keeps "Añadir"
    // disabled on this, but guard here too so no path commits at the base price.
    if (!canConfirmModifiers.value) return;
    const { price, labels } = modPreview.value;
    order.value = addLine(order.value, {
      productId: modProduct.value.id,
      name: modProduct.value.name,
      mods: labels,
      unit: price,
      tax: modProduct.value.tax,
    });
    closeModifiers();
    toast("Añadido al pedido", "✓");
  }

  // ---- order line controls --------------------------------------------------
  function step(key: string, delta: number): void {
    order.value = stepLine(order.value, key, delta);
  }

  function remove(key: string): void {
    order.value = removeLine(order.value, key);
  }

  /**
   * Comp a line (ticket 04): flag it `comp` + re-key so it never merges. Only the
   * order mutation lives here — the supervisor gate and the `comp` audit event are
   * the view's to orchestrate (it holds the actor/on-behalf the gate returned).
   */
  function comp(key: string): void {
    order.value = compLine(order.value, key);
  }

  // ---- discounts (ticket 05) ------------------------------------------------
  // The discount SHEET is opened here (its scope + target line), but the gate,
  // reason capture (in-sheet) and `discount` audit are the view's to orchestrate.
  const discountOpen = ref(false);
  const discountScope = ref<"line" | "order">("line");
  const discountLineKey = ref<string | null>(null);

  /** The line the sheet is discounting, resolved live (or null for order scope). */
  const discountLine = computed<OrderLine | null>(
    () => order.value.find((l) => l.key === discountLineKey.value) ?? null,
  );

  /** Open the sheet on a line (after the view's gate passes). */
  function openLineDiscount(key: string): void {
    discountScope.value = "line";
    discountLineKey.value = key;
    discountOpen.value = true;
  }

  /** Open the sheet on the whole order (after the view's gate passes). */
  function openOrderDiscount(): void {
    discountScope.value = "order";
    discountLineKey.value = null;
    discountOpen.value = true;
  }

  function closeDiscountSheet(): void {
    discountOpen.value = false;
  }

  /** Freeze a line discount via the pure rule (re-keys so it never merges). The
   * `discount` audit is the view's; here we only mutate the order. */
  function applyDiscountToLine(key: string, discount: Discount): void {
    order.value = applyLineDiscount(order.value, key, discount);
    discountOpen.value = false;
  }

  /** Set the single order-level discount (frozen `appliedCents`). */
  function setOrderDiscount(discount: OrderDiscount): void {
    orderDiscount.value = discount;
    discountOpen.value = false;
  }

  /** Clear a line's discount — no audit (nothing reached tender). */
  function clearDiscountFromLine(key: string): void {
    order.value = clearLineDiscount(order.value, key);
    discountOpen.value = false;
  }

  /** Clear the order discount — no audit. */
  function clearOrderDiscount(): void {
    orderDiscount.value = null;
    discountOpen.value = false;
  }

  // ---- split bill (ticket 06) ----------------------------------------------
  // Splitting parks the order partial-paid until every sub-ticket settles; each
  // sub-ticket tenders on its own method + tip (below). Split & tip are FREE acts
  // — no supervisor gate, no reason, no new audit; tenders stay actor-stamped.
  // NOTE (seam for ticket 07): the settled sub-tickets live in venta-screen-local
  // state and Cerrar mesa fires once all are paid — persisting a split-but-
  // unsettled sale that survives leaving the table (→ a held sale) is ticket 07's
  // job (`OpenSale.receipts` + `heldSaleRepository`); don't preempt it here.
  const splitOpen = ref(false);
  const splitMode = ref<"even" | "item" | null>(null);
  const splitN = ref(3);
  const splitTickets = ref<{ id: string; name: string }[]>([]);
  /** unitKey → ticketId | SHARED (the by-item assignment map). */
  const assignment = ref<Record<string, string>>({});
  /** The ticket units drop into on tap (by-item); may be SHARED. */
  const activeTicket = ref<string>("");
  /** Settled sub-tickets this split — ticketId → its frozen receipt. */
  const splitSettled = ref<Record<string, TenderReceipt>>({});

  /** The order flattened into per-unit rows for by-item assignment; each unit
   * carries its share of the line's net gross (`splitEven` over the qty) and the
   * ticket it's currently assigned to (or `null`). Returns (qty ≤ 0) are excluded. */
  const splitUnits = computed(() =>
    order.value
      .filter((l) => l.qty > 0)
      .flatMap((l) =>
        splitEven(lineGross(l), l.qty).map((cents, i) => {
          const key = unitKey(l.key, i);
          return { key, name: l.name, cents, assignedTo: assignment.value[key] ?? null };
        }),
      ),
  );

  /** The sub-tickets for the current mode, each with its share in cents:
   * EVEN = N equal parts (`splitEven`); BY-ITEM = the named tickets fed the
   * per-unit assignment (`splitByItem`, shared bucket spread evenly). */
  const subTickets = computed<{ id: string; name: string; cents: number }[]>(
    () => {
      if (splitMode.value === "even") {
        return splitEven(totals.value.total, splitN.value).map((cents, i) => ({
          id: `e${i}`,
          name: `Ticket ${i + 1}`,
          cents,
        }));
      }
      if (splitMode.value === "item") {
        const { perTicket } = splitByItem(
          order.value,
          splitTickets.value.map((t) => t.id),
          assignment.value,
          orderDiscount.value?.appliedCents ?? 0,
        );
        return splitTickets.value.map((t) => ({
          id: t.id,
          name: t.name,
          cents: perTicket[t.id] ?? 0,
        }));
      }
      return [];
    },
  );

  /** Units still unassigned in by-item mode — the "sin asignar" guard blocks
   * cobro (and continuing to the tickets) until 0. */
  const unassignedUnits = computed(() =>
    splitMode.value === "item"
      ? splitByItem(
          order.value,
          splitTickets.value.map((t) => t.id),
          assignment.value,
        ).unassignedUnits
      : 0,
  );
  const splitPaidCount = computed(
    () => subTickets.value.filter((t) => splitSettled.value[t.id]).length,
  );
  const splitOutstanding = computed(() =>
    subTickets.value.reduce(
      (sum, t) => sum + (splitSettled.value[t.id] ? 0 : t.cents),
      0,
    ),
  );
  const splitAllSettled = computed(
    () =>
      subTickets.value.length > 0 &&
      splitPaidCount.value === subTickets.value.length,
  );
  /** Once a sub-ticket has settled, the split shape (mode/N/assignment) locks so
   * settled amounts can't shift under a paid ticket. */
  const splitLocked = computed(() => splitPaidCount.value > 0);

  /** Whether a shared "Compartida" bucket holds any units (for its chip). */
  const sharedUnits = computed(
    () => splitUnits.value.filter((u) => u.assignedTo === SHARED).length,
  );

  function openSplit(): void {
    tenderOpen.value = false;
    splitMode.value = null;
    splitN.value = 3;
    splitTickets.value = [
      { id: "t1", name: "Ticket 1" },
      { id: "t2", name: "Ticket 2" },
    ];
    activeTicket.value = "t1";
    assignment.value = {};
    splitSettled.value = {};
    splitOpen.value = true;
  }
  function closeSplit(): void {
    splitOpen.value = false;
  }
  function setSplitMode(mode: "even" | "item"): void {
    if (splitLocked.value) return;
    splitMode.value = mode;
  }
  function stepSplitN(delta: number): void {
    if (splitLocked.value) return;
    splitN.value = Math.min(8, Math.max(2, splitN.value + delta));
  }
  function addSplitTicket(): void {
    if (splitLocked.value) return;
    const next = splitTickets.value.length + 1;
    splitTickets.value = [
      ...splitTickets.value,
      { id: `t${next}-${splitUnits.value.length}${next}`, name: `Ticket ${next}` },
    ];
  }
  function setActiveTicket(id: string): void {
    activeTicket.value = id;
  }
  /** Tap a unit (variant A): drop it in the active ticket, or free it if it's
   * already assigned. Locked once any sub-ticket has settled. */
  function assignUnit(key: string): void {
    if (splitLocked.value) return;
    const next = { ...assignment.value };
    if (next[key]) delete next[key];
    else next[key] = activeTicket.value;
    assignment.value = next;
  }
  /** Close the fully-settled split and free the table (Cerrar mesa). */
  function finishSplit(): void {
    if (!splitAllSettled.value) return;
    splitOpen.value = false;
    orderDiscount.value = null;
    opts.onCloseTable();
  }

  // ---- tender + tip + ticket ------------------------------------------------
  // The tender sheet settles either the WHOLE order or, mid-split, one sub-ticket
  // — `tenderContext` says which, and the base amount, tip and cash math key off
  // it. The tip is decided here per sub-ticket (ticket 06) and frozen into the
  // `TenderInput`/`TenderReceipt`.
  type TenderContext =
    | { kind: "whole" }
    | { kind: "sub"; ticketId: string; name: string };
  type TipChoice = "none" | TipMethod;

  const tenderOpen = ref(false);
  const ticketOpen = ref(false);
  const tenderContext = ref<TenderContext>({ kind: "whole" });
  const tenderMethod = ref<TenderMethod>("cash");
  /** Cash tendered, in cents; `null` until a quick-cash chip is chosen. */
  const given = ref<number | null>(null);
  /** The frozen sale the ticket renders, set once a whole-order tender confirms. */
  const receipt = ref<TenderReceipt | null>(null);

  // Tip state — resolved into a frozen `Tip` at confirm. `none` = sin propina;
  // `round` (cash keep-the-change) fixes `given` to the chosen target so change
  // lands at 0; `payment_type` is deferred (no payment-methods catalog yet).
  const tipMethod = ref<TipChoice>("none");
  const tipPct = ref(10);
  const tipAmountCents = ref(200);
  const tipTarget = ref<number | null>(null);

  /** Cents already settled on this sale before now (a recovered partial-paid held
   * sale carries prior receipts); the whole-order tender charges the remainder. */
  const alreadySettled = computed(() => opts.settledCents?.() ?? 0);

  /** The amount the open tender settles: the whole-order outstanding (total less
   * anything already settled), or the chosen sub-ticket's share mid-split. */
  const tenderBase = computed(() => {
    const ctx = tenderContext.value;
    return ctx.kind === "sub"
      ? (subTickets.value.find((t) => t.id === ctx.ticketId)?.cents ?? 0)
      : Math.max(0, totals.value.total - alreadySettled.value);
  });
  const tenderTitle = computed(() =>
    tenderContext.value.kind === "sub" ? tenderContext.value.name : "Cobro",
  );
  /** Splitting is offered only on the whole-order tender, never a sub-ticket. */
  const canSplit = computed(() => tenderContext.value.kind === "whole");

  /** Round-up cash targets for a keep-the-change tip: the next whole euro over
   * the base, +1 €, and the next 5 €. */
  const roundTargets = computed(() => {
    const base = tenderBase.value;
    const nextEuro = Math.ceil(base / 100) * 100;
    return [nextEuro, nextEuro + 100, Math.ceil(base / 500) * 500].filter(
      (v, i, a) => v > base && a.indexOf(v) === i,
    );
  });

  /** The resolved tip for the open tender (null = sin propina). */
  const tenderTip = computed<Tip | null>(() => {
    const base = tenderBase.value;
    switch (tipMethod.value) {
      case "percent":
        return resolveTip("percent", base, { pct: tipPct.value });
      case "amount":
        return resolveTip("amount", base, { amountCents: tipAmountCents.value });
      case "round":
        return tipTarget.value == null
          ? null
          : resolveTip("round", base, { givenCents: tipTarget.value });
      default:
        return null;
    }
  });
  const tenderTipCents = computed(() => tenderTip.value?.amountCents ?? 0);
  /** Base + tip — what the customer actually pays. */
  const tenderDue = computed(() => tenderBase.value + tenderTipCents.value);

  /** The quick-cash chips for the amount due (card path ignores them). */
  const cashOptions = computed(() => quickCash(tenderDue.value));

  /** The effective cash given: the round target fixes it, else the chosen chip. */
  const effectiveGiven = computed(() =>
    tipMethod.value === "round" ? tipTarget.value : given.value,
  );
  /** Change owed over base + tip, or `null` before an amount is set. */
  const change = computed(() =>
    effectiveGiven.value == null ? null : effectiveGiven.value - tenderDue.value,
  );
  /** Card settles exactly; a round tip fixes the amount; cash needs a chip that
   * covers base + tip. */
  const canConfirm = computed(() => {
    if (tenderMethod.value === "card") return true;
    if (tipMethod.value === "round") return tipTarget.value != null;
    return given.value != null && given.value >= tenderDue.value;
  });

  /** The Propina block's view — method, magnitudes, resolved cents + the
   * round-up targets, and whether redondeo is available (cash only). */
  const tipView = computed(() => ({
    method: tipMethod.value,
    pct: tipPct.value,
    amountCents: tipAmountCents.value,
    target: tipTarget.value,
    cents: tenderTipCents.value,
    roundTargets: roundTargets.value,
    roundEnabled: tenderMethod.value === "cash",
  }));

  function resetTip(): void {
    tipMethod.value = "none";
    tipPct.value = 10;
    tipAmountCents.value = 200;
    tipTarget.value = null;
  }
  function selectTipMethod(m: TipChoice): void {
    tipMethod.value = m;
    if (m === "round") tipTarget.value = roundTargets.value[0] ?? null;
  }
  function setTipPct(pct: number): void {
    tipPct.value = pct;
  }
  function setTipAmount(cents: number): void {
    tipAmountCents.value = cents;
  }
  function setTipTarget(target: number): void {
    tipTarget.value = target;
  }

  /** Open the whole-order tender sheet, cash + sin propina, no amount yet. */
  function openTender(): void {
    if (isEmpty.value) return;
    if (!cash.isOpen.value) {
      toast("Abre la caja para cobrar", "🔒");
      return;
    }
    tenderContext.value = { kind: "whole" };
    tenderMethod.value = "cash";
    given.value = null;
    resetTip();
    tenderOpen.value = true;
  }

  /** Tender one sub-ticket mid-split — the tender sheet reopens scoped to it. */
  function openSubTender(ticketId: string): void {
    const t = subTickets.value.find((x) => x.id === ticketId);
    if (!t || splitSettled.value[ticketId]) return;
    tenderContext.value = { kind: "sub", ticketId, name: t.name };
    tenderMethod.value = "cash";
    given.value = null;
    resetTip();
    tenderOpen.value = true;
  }

  function selectMethod(method: TenderMethod): void {
    tenderMethod.value = method;
    given.value = null;
    // Redondeo is cash-only — fall back to sin propina on card.
    if (method === "card" && tipMethod.value === "round") resetTip();
  }

  function selectCash(amount: number): void {
    given.value = amount;
  }

  function closeTender(): void {
    // Mid-split, dismissing a sub-ticket tender drops back to the split list.
    tenderOpen.value = false;
  }

  /**
   * Settle through the `tenderOrder` use-case (validates given ≥ base + tip,
   * computes change, allocates the local number off the seam). A WHOLE-order
   * tender freezes the receipt + shows the ticket; a SUB-ticket tender records
   * into the split and returns to the list (Cerrar mesa fires when all settle).
   */
  async function confirmTender(): Promise<void> {
    const base = tenderBase.value;
    const tip = tenderTip.value ?? undefined;
    const due = tenderDue.value;
    const givenCents =
      tenderMethod.value === "card"
        ? due
        : tipMethod.value === "round"
          ? tipTarget.value
          : given.value;
    if (givenCents == null) return;

    const result = await tenderOrder(tenderRepository, base, {
      method: tenderMethod.value,
      givenCents,
      tip,
    });
    result.match(
      (outcome) => {
        const ctx = tenderContext.value;
        const rec: TenderReceipt = {
          code: activeCode.value,
          // A sub-ticket's exact line set is a by-item detail T7 will persist; the
          // mock receipt carries its total so the drawer + Z takings stay right.
          lines: ctx.kind === "whole" ? order.value : [],
          totals:
            ctx.kind === "whole"
              ? totals.value
              : { total: base, taxByRate: {}, base, discountCents: 0 },
          method: tenderMethod.value,
          givenCents,
          changeCents: outcome.changeCents,
          localNumber: outcome.localNumber,
          tip,
          server: actingOperator.value?.name,
        };
        // Cash (incl. a kept-change tip) stays in the drawer net of change; card
        // rides the Z's info-only takings-by-method summary at the charged amount.
        if (tenderMethod.value === "cash") {
          cash.recordCashReceipt(givenCents - outcome.changeCents);
        } else {
          cash.recordCardReceipt(due);
        }

        if (ctx.kind === "whole") {
          receipt.value = rec;
          tenderOpen.value = false;
          ticketOpen.value = true;
          toast(
            tenderMethod.value === "cash"
              ? "Ticket impreso · cajón abierto"
              : "Ticket impreso",
            "🖨️",
          );
        } else {
          splitSettled.value = { ...splitSettled.value, [ctx.ticketId]: rec };
          // Hand the settled sub-ticket to the session: a split-but-unsettled
          // direct sale must persist as a held sale so it survives leaving the
          // screen (ticket 06 → 07). Tables track this on the floor (no-op there).
          opts.onReceipt?.(rec);
          tenderOpen.value = false; // back to the split list
          toast(`${ctx.name} cobrado`, "✓");
        }
      },
      (e) => toast(e.message, "✕"),
    );
  }

  function reprint(): void {
    toast(
      receipt.value?.method === "cash"
        ? "Reimprimiendo ticket · cajón abierto"
        : "Reimprimiendo ticket…",
      "🖨️",
    );
  }

  /**
   * Ticket "Cerrar mesa": dismiss the ticket, then hand off to the session, which
   * clears the table's order, frees it and routes back to Sala. Closing the loop
   * on this table is the session's job — the local number was already allocated at
   * tender confirm, so nothing to bump here.
   */
  function newOrder(): void {
    ticketOpen.value = false;
    receipt.value = null;
    orderDiscount.value = null; // don't carry a discount onto the next table
    opts.onCloseTable();
  }

  return {
    // catalog
    railItems,
    activeCat,
    visibleProducts,
    selectCategory,
    // order
    order,
    totals,
    subtotal,
    isEmpty,
    tapProduct,
    step,
    remove,
    comp,
    // discounts
    discountReasons,
    orderDiscount,
    discountOpen,
    discountScope,
    discountLine,
    reasonLabel,
    openLineDiscount,
    openOrderDiscount,
    closeDiscountSheet,
    applyDiscountToLine,
    setOrderDiscount,
    clearDiscountFromLine,
    clearOrderDiscount,
    // modifier sheet
    modProduct,
    modSelection,
    modPreview,
    canConfirmModifiers,
    setRadio,
    toggleCheck,
    confirmModifiers,
    closeModifiers,
    // tender + tip + ticket
    tenderOpen,
    ticketOpen,
    tenderMethod,
    given,
    cashOptions,
    change,
    canConfirm,
    canSplit,
    tenderBase,
    tenderDue,
    tenderTipCents,
    tenderTitle,
    tipView,
    receipt,
    openTender,
    selectMethod,
    selectCash,
    selectTipMethod,
    setTipPct,
    setTipAmount,
    setTipTarget,
    confirmTender,
    closeTender,
    reprint,
    newOrder,
    // split (ticket 06)
    splitOpen,
    splitMode,
    splitN,
    splitUnits,
    subTickets,
    activeTicket,
    unassignedUnits,
    splitSettled,
    splitPaidCount,
    splitOutstanding,
    splitAllSettled,
    splitLocked,
    sharedUnits,
    openSplit,
    closeSplit,
    setSplitMode,
    stepSplitN,
    addSplitTicket,
    setActiveTicket,
    assignUnit,
    openSubTender,
    finishSplit,
    // lifecycle
    load,
  };
}
