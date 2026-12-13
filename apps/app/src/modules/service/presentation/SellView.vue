<script setup lang="ts">
// The venta terminal — the thin view that binds the `useSell` view-model to the
// rail, product grid, order pane, modifier sheet and the tender / ticket overlays.
// Ports sell-tender-terminal.html 1:1. Renders inside the app's TouchShell stage,
// so it owns just the 3-column `main` plus the fixed overlays.
//
// Ticket 07: the SAME view serves ANY anchor — a table (route `mesa`, order stored
// on the floor plan), an ephemeral direct sale or a recovered held sale (route
// `venta`, order on the session's `currentSale`). What it's serving comes from the
// service session, not a route prop; the header/receipt use the session's label.
import { computed, onMounted, ref } from "vue";
import { useRoute } from "vue-router";
import { useToast } from "../../../lib/toast";
import { useServiceSession } from "../../floor/presentation/view-models/useServiceSession";
import { useOperatorSession } from "../../operators/presentation/view-models/useOperatorSession";
import {
  useSupervisorGate,
  type AuthResult,
} from "../../operators/presentation/view-models/useSupervisorGate";
import DiscountSheet, { type DiscountDraft } from "./DiscountSheet.vue";
import HoldSaleSheet from "./HoldSaleSheet.vue";
import ModifierSheet from "./ModifierSheet.vue";
import OrderPane from "./OrderPane.vue";
import ProductTiles from "./ProductTiles.vue";
import RailNav from "./RailNav.vue";
import SplitSheet from "./SplitSheet.vue";
import TenderSheet from "./TenderSheet.vue";
import TicketSheet from "./TicketSheet.vue";
import { useSell } from "./view-models/useSell";

const route = useRoute();
const { show: toast } = useToast();

// The venta screen serves whatever the shared session is pointing at: a table
// binds its live order (so building a pedido writes back onto the Sala plan), a
// direct/held sale binds the OpenSale's order. `heading` is the pane + ticket
// label; `canHold` gates the "En espera" CTA; close-out and park delegate to the
// session; a settled sub-ticket is recorded there (ticket 06 → 07 persistence).
const {
  order,
  currentLabel,
  currentPax,
  currentSettledCents,
  canHold,
  currentSale,
  load: loadSession,
  enterTable,
  enterDirectSale,
  closeSale,
  holdCurrentSale,
  recordReceipt,
} = useServiceSession();
const heading = currentLabel;
const pax = currentPax;

const {
  railItems,
  activeCat,
  visibleProducts,
  selectCategory,
  totals,
  subtotal,
  isEmpty,
  tapProduct,
  step,
  remove,
  comp,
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
  modProduct,
  modSelection,
  modPreview,
  canConfirmModifiers,
  setRadio,
  toggleCheck,
  confirmModifiers,
  closeModifiers,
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
  load: loadSell,
} = useSell({
  getCode: () => heading.value,
  order,
  onCloseTable: closeSale,
  onReceipt: recordReceipt,
  settledCents: () => currentSettledCents.value,
});

onMounted(async () => {
  await loadSession(); // floor plan (so a table + its order resolve)
  // Sync what this route serves: a table from its :code param, else a direct/held
  // sale (a fresh direct sale unless one was recovered / started before routing).
  if (route.name === "mesa") enterTable(String(route.params.code ?? ""));
  else enterDirectSale();
  await loadSell(); // the carta for the grid
});

// --- En espera (park + name = open a tab, ticket 07) ---------------------
// A free act (no gate/reason/audit). The sheet captures the alias; a held sale
// pre-fills its existing name so re-parking keeps it.
const holdOpen = ref(false);
const holdSuggested = computed(() =>
  currentSale.value?.anchor.kind === "alias" ? currentSale.value.anchor.name : "",
);
function onHold(): void {
  holdOpen.value = true;
}
async function onConfirmHold(name: string): Promise<void> {
  holdOpen.value = false;
  await holdCurrentSale(name);
}

function onEnviar(): void {
  toast("Comanda enviada a cocina", "✓");
}

// --- Gated exception acts ------------------------------------------------
// The shared supervisor gate → audit chain from ticket 01. Comp is per-line
// (ticket 04, no reason); discounts (ticket 05) gate first, then compose the
// reason + magnitude in the DiscountSheet, then emit one `discount` audit.
const gate = useSupervisorGate();
const { emitAudit, roster } = useOperatorSession();

/**
 * Comp / Invitar a line (ticket 04): supervisor-gated, stamps a `comp` audit
 * event with the line's amount, then flags the line via the pure `compLine`
 * rule. NO reason — ticket 04 fixed comp as no-reason-catalog (only a Return,
 * deferred, carries a void reason). Free remove needs none of this — it rides
 * the plain `remove` emit straight to the order rule.
 */
async function onComp(key: string): Promise<void> {
  const line = order.value.find((l) => l.key === key);
  if (!line) return;
  const auth = await gate.requestAuthorization("comp");
  if (!auth) return; // operator cancelled the override
  await emitAudit({
    action: "comp",
    actorId: auth.actorId,
    onBehalfId: auth.onBehalfId,
    amountCents: line.unit * line.qty,
    lineRef: line.key,
    note: line.name,
  });
  comp(key);
  toast(`Invitación · ${line.name}`, "🎁");
}

// --- Discounts (ticket 05) -----------------------------------------------
// The gate runs FIRST (validated proto: the sheet header carries the "🔒
// Autorizado por …" badge), then the sheet composes the reason + magnitude, and
// Aplicar emits the single `discount` audit. `pendingDiscountAuth` holds the
// gate's result across that gap.
const pendingDiscountAuth = ref<AuthResult | null>(null);

function operatorName(id: string): string {
  return roster.value.find((o) => o.id === id)?.name ?? "—";
}

/** The header badge for the open sheet — names who authorized (and, on an
 * override, the operator it was authorized for). */
const discountAuthLabel = computed(() => {
  const auth = pendingDiscountAuth.value;
  if (!auth) return "";
  return auth.onBehalfId
    ? `Autorizado por ${operatorName(auth.actorId)} · para ${operatorName(auth.onBehalfId)}`
    : `Autorizado por ${operatorName(auth.actorId)}`;
});

/** The gross the sheet's discount reduces: a line's raw gross (so re-applying
 * replaces, not stacks) or the order subtotal. */
const discountGross = computed(() =>
  discountScope.value === "line"
    ? (discountLine.value?.unit ?? 0) * (discountLine.value?.qty ?? 0)
    : subtotal.value,
);
const discountHasExisting = computed(() =>
  discountScope.value === "line"
    ? !!discountLine.value?.discount
    : !!orderDiscount.value,
);

async function onLineDiscount(key: string): Promise<void> {
  const auth = await gate.requestAuthorization("discount");
  if (!auth) return; // operator cancelled the override
  pendingDiscountAuth.value = auth;
  openLineDiscount(key);
}

async function onOrderDiscount(): Promise<void> {
  const auth = await gate.requestAuthorization("discount");
  if (!auth) return;
  pendingDiscountAuth.value = auth;
  openOrderDiscount();
}

/** Aplicar: emit the single `discount` audit (with the composed reason + amount),
 * then freeze the discount via the pure rule. */
async function onApplyDiscount(draft: DiscountDraft): Promise<void> {
  const auth = pendingDiscountAuth.value;
  if (!auth) return;
  const scope = discountScope.value;
  const lineKey = discountLine.value?.key;
  await emitAudit({
    action: "discount",
    actorId: auth.actorId,
    onBehalfId: auth.onBehalfId,
    reasonId: draft.reasonId,
    amountCents: draft.appliedCents,
    lineRef: scope === "line" ? lineKey : undefined,
  });
  if (scope === "line" && lineKey) applyDiscountToLine(lineKey, draft);
  else setOrderDiscount(draft);
  pendingDiscountAuth.value = null;
  toast(`Descuento · ${reasonLabel(draft.reasonId)}`, "🏷️");
}

/** Quitar descuento — no audit (nothing reached tender). */
function onClearDiscount(): void {
  if (discountScope.value === "line" && discountLine.value) {
    clearDiscountFromLine(discountLine.value.key);
  } else {
    clearOrderDiscount();
  }
  pendingDiscountAuth.value = null;
  toast("Descuento quitado", "✓");
}

function onCloseDiscount(): void {
  pendingDiscountAuth.value = null;
  closeDiscountSheet();
}
</script>

<template>
  <div class="main">
    <RailNav :items="railItems" :active-cat="activeCat" @select="selectCategory" />
    <ProductTiles :products="visibleProducts" @tap="tapProduct" />
    <OrderPane
      :heading="heading"
      :pax="pax"
      :lines="order"
      :totals="totals"
      :subtotal="subtotal"
      :order-discount="orderDiscount"
      :reason-label="reasonLabel"
      :empty="isEmpty"
      :can-hold="canHold"
      @step="step"
      @remove="remove"
      @cobrar="openTender"
      @enviar="onEnviar"
      @comp="onComp"
      @line-discount="onLineDiscount"
      @open-order-discount="onOrderDiscount"
      @hold="onHold"
    />

    <DiscountSheet
      :open="discountOpen"
      :scope="discountScope"
      :gross="discountGross"
      :line-name="discountLine?.name"
      :line-unit="discountLine?.unit"
      :line-qty="discountLine?.qty"
      :reasons="discountReasons"
      :auth-label="discountAuthLabel"
      :has-existing="discountHasExisting"
      @apply="onApplyDiscount"
      @clear="onClearDiscount"
      @close="onCloseDiscount"
    />

    <ModifierSheet
      :product="modProduct"
      :selection="modSelection"
      :price="modPreview.price"
      :can-confirm="canConfirmModifiers"
      @set-radio="setRadio"
      @toggle-check="toggleCheck"
      @confirm="confirmModifiers"
      @close="closeModifiers"
    />

    <TenderSheet
      :open="tenderOpen"
      :code="heading"
      :title="tenderTitle"
      :base="tenderBase"
      :due="tenderDue"
      :tip="tipView"
      :method="tenderMethod"
      :given="given"
      :cash-options="cashOptions"
      :change="change"
      :can-confirm="canConfirm"
      :can-split="canSplit"
      @select-method="selectMethod"
      @select-cash="selectCash"
      @select-tip-method="selectTipMethod"
      @set-tip-pct="setTipPct"
      @set-tip-amount="setTipAmount"
      @set-tip-target="setTipTarget"
      @split="openSplit"
      @confirm="confirmTender"
      @close="closeTender"
    />

    <SplitSheet
      :open="splitOpen"
      :code="heading"
      :mode="splitMode"
      :n="splitN"
      :units="splitUnits"
      :sub-tickets="subTickets"
      :active-ticket="activeTicket"
      :unassigned="unassignedUnits"
      :settled="splitSettled"
      :paid-count="splitPaidCount"
      :outstanding="splitOutstanding"
      :all-settled="splitAllSettled"
      :locked="splitLocked"
      :shared-units="sharedUnits"
      :total="totals.total"
      @set-mode="setSplitMode"
      @step-n="stepSplitN"
      @add-ticket="addSplitTicket"
      @set-active="setActiveTicket"
      @assign-unit="assignUnit"
      @open-sub="openSubTender"
      @finish="finishSplit"
      @close="closeSplit"
    />

    <TicketSheet
      :open="ticketOpen"
      :receipt="receipt"
      @reprint="reprint"
      @new-order="newOrder"
      @close="newOrder"
    />

    <HoldSaleSheet
      :open="holdOpen"
      :suggested="holdSuggested"
      :total="totals.total"
      @confirm="onConfirmHold"
      @close="holdOpen = false"
    />
  </div>
</template>

<style scoped>
.main {
  height: 100%;
  display: grid;
  grid-template-columns: 176px 1fr 360px;
  min-height: 0;
}
@media (max-width: 900px) {
  .main {
    grid-template-columns: 132px 1fr;
  }
}
</style>
