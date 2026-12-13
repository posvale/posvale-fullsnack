<script setup lang="ts">
// The running-order pane — the venta screen's right column. Ports the proto's
// `.order` (sell-tender-terminal.html:178): head (table + ronda), the line list
// (or the empty state), and the foot with the tax-grouped totals and the
// Cobrar / Enviar CTAs. Pure presentation — every mutation is emitted upward.
import { computed, ref } from "vue";
import { euro } from "../../../lib/money";
import type { OrderDiscount } from "../../order/domain/model/discount";
import { lineGross, type OrderLine } from "../../order/domain/model/order";
import type { OrderTotals } from "../../order/domain/model/totals";

const props = defineProps<{
  /** The sale's header label — "Mesa 6", "Venta directa" or a held-sale alias. */
  heading: string;
  /** Seats at the served table (0 for a non-table sale — hides "· N comensales"). */
  pax: number;
  lines: OrderLine[];
  totals: OrderTotals;
  /** The order sum before the order discount — the "Subtotal" the foot shows. */
  subtotal: number;
  /** The single order-level discount, or null (ticket 05). */
  orderDiscount: OrderDiscount | null;
  /** Resolve a discount reason id to its label for the attributed sub-rows. */
  reasonLabel: (id: string) => string;
  empty: boolean;
  /** Whether "En espera" (park + name = open a tab) is offered — a non-table sale
   * with lines (ticket 07). A table is already anchored, so never held. */
  canHold: boolean;
}>();

const emit = defineEmits<{
  step: [key: string, delta: number];
  remove: [key: string];
  /** Comp / Invitar a specific line (ticket 04) — supervisor-gated in the view. */
  comp: [key: string];
  /** Discount a specific line (ticket 05) — supervisor-gated in the view. */
  lineDiscount: [key: string];
  /** Open the whole-order discount sheet (ticket 05) — gated in the view. */
  openOrderDiscount: [];
  cobrar: [];
  enviar: [];
  /** Poner en espera — park + name the sale = open a tab (ticket 07). */
  hold: [];
}>();

/**
 * The line whose inline action row is open (ticket 04, prototype variant B). Tap
 * the line body to toggle; only one open at a time. Pure UI state — the acts
 * themselves emit up. Reset whenever an act fires so the row collapses.
 */
const expandedKey = ref<string | null>(null);
function toggleLine(key: string): void {
  expandedKey.value = expandedKey.value === key ? null : key;
}
function act(name: "remove" | "comp" | "lineDiscount", key: string): void {
  if (name === "remove") emit("remove", key);
  else if (name === "comp") emit("comp", key);
  else emit("lineDiscount", key);
  expandedKey.value = null;
}

/** The net (post-discount) gross of a line, for the attributed sub-row. */
function lineNet(l: OrderLine): number {
  return lineGross(l);
}

/** Sum of the comped lines' original gross — the visible "Invitaciones" credit
 * (a comped line's `lineGross` is 0, so this never reaches the grand total). */
const compCredit = computed(() =>
  props.lines
    .filter((l) => l.comp)
    .reduce((sum, l) => sum + l.unit * l.qty, 0),
);

/** VAT rows, one per rate, ascending — matches the proto's `Object.keys().sort()`. */
const vatRows = computed(() =>
  Object.keys(props.totals.taxByRate)
    .map(Number)
    .sort((a, b) => a - b)
    .map((rate) => ({ rate, vat: props.totals.taxByRate[rate] ?? 0 })),
);
</script>

<template>
  <aside class="order" aria-label="Pedido">
    <div class="order-head">
      <div class="table">
        <b>{{ heading }}</b><span v-if="pax">· {{ pax }} comensales</span>
      </div>
      <div class="waiter">Ronda 1<br />Comanda abierta</div>
    </div>

    <div class="lines">
      <div v-if="empty" class="empty">
        <div class="big">🍽️</div>
        <div>Pedido vacío<br />Toca un producto para empezar</div>
      </div>
      <div
        v-for="l in lines"
        v-else
        :key="l.key"
        class="line"
        :class="{ expanded: expandedKey === l.key, comped: l.comp }"
        @click="toggleLine(l.key)"
      >
        <div class="qty num">{{ l.qty }}×</div>
        <div class="l-body">
          <div class="l-name">
            {{ l.name }}
            <span v-if="l.comp" class="tag-comp">Invitación</span>
          </div>
          <div v-if="l.mods.length" class="l-mods">{{ l.mods.join(" · ") }}</div>
          <div class="l-unit num">{{ euro(l.unit) }} · IVA {{ l.tax }}%</div>
        </div>
        <div class="l-right">
          <div class="l-total num" :class="{ struck: l.comp || !!l.discount }">
            {{ euro(l.unit * l.qty) }}
          </div>
          <div class="l-controls">
            <button
              class="step rm"
              type="button"
              aria-label="Quitar uno"
              @click.stop="$emit('step', l.key, -1)"
            >
              –
            </button>
            <button
              class="step"
              type="button"
              aria-label="Añadir uno"
              @click.stop="$emit('step', l.key, 1)"
            >
              +
            </button>
          </div>
        </div>

        <!-- Comped line: the visible "Invitación −€X" credit the spec requires. -->
        <div v-if="l.comp" class="credit">
          <span>↳ Invitación de la casa</span>
          <span class="num">−{{ euro(l.unit * l.qty) }}</span>
        </div>

        <!-- Discounted line: the attributed net sub-row (ticket 05). -->
        <div v-if="l.discount && !l.comp" class="credit disc">
          <span>↳ {{ reasonLabel(l.discount.reasonId) }}</span>
          <span class="num"
            >−{{ euro(l.discount.appliedCents) }} → {{ euro(lineNet(l)) }}</span
          >
        </div>

        <!-- Prototype variant B: acts drop in beneath the tapped line. -->
        <div v-if="expandedKey === l.key" class="inline-acts" @click.stop>
          <button
            class="lact danger"
            type="button"
            @click="act('remove', l.key)"
          >
            🗑 Quitar
          </button>
          <button
            v-if="!l.comp"
            class="lact"
            type="button"
            @click="act('lineDiscount', l.key)"
          >
            {{ l.discount ? "Editar descuento" : "Descuento" }}
            <span class="lk" aria-hidden="true">🔒</span>
          </button>
          <button
            v-if="!l.comp"
            class="lact"
            type="button"
            @click="act('comp', l.key)"
          >
            Invitar <span class="lk" aria-hidden="true">🔒</span>
          </button>
        </div>
      </div>
    </div>

    <div class="order-foot">
      <div class="gated-acts">
        <button
          class="gated"
          type="button"
          :disabled="empty"
          @click="$emit('openOrderDiscount')"
        >
          {{ orderDiscount ? "Editar descuento del pedido" : "Descuento del pedido" }}
          <span class="lock" aria-hidden="true">🔒</span>
        </button>
      </div>

      <div class="totals">
        <div v-if="compCredit" class="row credit-row">
          <span>Invitaciones</span
          ><span class="num">−{{ euro(compCredit) }}</span>
        </div>
        <!-- Order discount (ticket 05): Subtotal appears only when one is present,
             then the attributed discount row, both above the taxable base. -->
        <template v-if="orderDiscount">
          <div class="row">
            <span>Subtotal</span><span class="num">{{ euro(subtotal) }}</span>
          </div>
          <div class="row credit-row disc">
            <span>Descuento · {{ reasonLabel(orderDiscount.reasonId) }}</span
            ><span class="num">−{{ euro(subtotal - totals.total) }}</span>
          </div>
        </template>
        <div class="row">
          <span>Base imponible</span><span class="num">{{ euro(totals.base) }}</span>
        </div>
        <div v-for="r in vatRows" :key="r.rate" class="row">
          <span>IVA {{ r.rate }}%</span><span class="num">{{ euro(r.vat) }}</span>
        </div>
        <div class="row grand">
          <span>Total</span><b class="num">{{ euro(totals.total) }}</b>
        </div>
      </div>
      <div class="foot-actions">
        <button
          class="btn btn-cobrar"
          type="button"
          :disabled="empty"
          @click="$emit('cobrar')"
        >
          <span>Cobrar e imprimir</span>
          <span class="amt num">{{ euro(totals.total) }}</span>
        </button>
        <div class="foot-secondary" :class="{ split: canHold }">
          <!-- Poner en espera: park + name the sale = open a tab (ticket 07).
               A free act; only offered on a non-table sale carrying lines. -->
          <button
            v-if="canHold"
            class="btn btn-ghost"
            type="button"
            @click="$emit('hold')"
          >
            ⏸ En espera
          </button>
          <button
            class="btn btn-ghost"
            type="button"
            :disabled="empty"
            @click="$emit('enviar')"
          >
            Enviar a cocina
          </button>
        </div>
      </div>
    </div>
  </aside>
</template>

<style scoped>
.order {
  background: var(--panel);
  border-left: 1px solid var(--line);
  display: grid;
  grid-template-rows: auto 1fr auto;
  min-height: 0;
}
.order-head {
  padding: 14px 16px;
  border-bottom: 1px solid var(--line);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.order-head .table {
  display: flex;
  align-items: baseline;
  gap: 8px;
}
.order-head .table b {
  font-size: 17px;
  font-weight: 800;
  letter-spacing: -0.01em;
}
.order-head .table span {
  font-size: 13px;
  color: var(--muted);
}
.order-head .waiter {
  font-size: 12px;
  color: var(--faint);
  text-align: right;
}

.lines {
  overflow-y: auto;
  padding: 8px 10px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.empty {
  height: 100%;
  display: grid;
  place-content: center;
  gap: 8px;
  text-align: center;
  color: var(--faint);
  padding: 30px;
}
.empty .big {
  font-size: 30px;
}
.line {
  display: grid;
  grid-template-columns: 40px 1fr auto;
  gap: 10px 10px;
  align-items: start;
  padding: 10px 8px;
  border-radius: var(--radius-sm);
  border: 1px solid transparent;
  cursor: pointer;
  transition:
    background 0.12s,
    border-color 0.12s;
}
.line:hover {
  background: var(--panel-2);
}
.line.expanded {
  background: var(--panel-2);
  border-color: var(--line);
}
.line.comped {
  background: color-mix(in srgb, var(--warn-soft) 40%, transparent);
}
/* The "Invitación" pill on a comped line's name. */
.tag-comp {
  margin-left: 8px;
  font-size: 10px;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--warn);
  background: var(--warn-soft);
  padding: 2px 6px;
  border-radius: 999px;
  vertical-align: middle;
}
.l-total.struck {
  text-decoration: line-through;
  color: var(--faint);
  font-weight: 650;
}
/* The visible per-line credit under a comped line (spans the whole line grid). */
.credit {
  grid-column: 1 / -1;
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding-left: 50px;
  font-size: 12px;
  color: var(--warn);
}
.credit .num {
  font-weight: 800;
}
/* A line discount's attributed net sub-row — accent, distinct from comp's warn. */
.credit.disc {
  color: var(--accent);
}
/* Prototype variant B — the inline action row beneath the tapped line. */
.inline-acts {
  grid-column: 1 / -1;
  display: flex;
  gap: 6px;
  padding-top: 8px;
  border-top: 1px dashed var(--line-strong);
}
.lact {
  flex: 1;
  padding: 11px 12px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--line-strong);
  background: var(--panel);
  color: var(--ink);
  font-weight: 700;
  font-size: 13px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
}
.lact:hover {
  border-color: var(--muted);
}
.lact:active {
  transform: scale(0.98);
}
.lact.danger {
  color: var(--danger);
  border-color: color-mix(in srgb, var(--danger) 35%, var(--line));
}
.lact.danger:hover {
  background: var(--danger-soft);
}
.lact .lk {
  font-size: 11px;
  opacity: 0.6;
}
.qty {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 34px;
  height: 30px;
  padding: 0 8px;
  border-radius: 8px;
  background: var(--accent-soft);
  color: var(--accent);
  font-weight: 800;
  font-size: 14px;
  border: 1px solid color-mix(in srgb, var(--accent) 22%, transparent);
}
.l-body .l-name {
  font-size: 14px;
  font-weight: 650;
  line-height: 1.25;
}
.l-body .l-mods {
  font-size: 12px;
  color: var(--muted);
  margin-top: 2px;
}
.l-body .l-unit {
  font-size: 11px;
  color: var(--faint);
  margin-top: 3px;
}
.l-right {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 6px;
}
.l-total {
  font-weight: 800;
  font-size: 14px;
}
.l-controls {
  display: flex;
  gap: 4px;
}
.step {
  width: 30px;
  height: 30px;
  border-radius: 8px;
  border: 1px solid var(--line);
  background: var(--panel);
  cursor: pointer;
  font-size: 17px;
  line-height: 1;
  display: grid;
  place-items: center;
  color: var(--muted);
}
.step:hover {
  border-color: var(--line-strong);
  color: var(--ink);
}
.step.rm:hover {
  color: var(--danger);
  border-color: color-mix(in srgb, var(--danger) 40%, var(--line));
}

.order-foot {
  border-top: 1px solid var(--line);
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.gated-acts {
  display: grid;
  grid-template-columns: 1fr;
  gap: 8px;
}
.gated {
  padding: 11px 10px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--line-strong);
  background: var(--panel-2);
  color: var(--ink);
  font-weight: 700;
  font-size: 13px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
}
.gated:not(:disabled):hover {
  border-color: var(--muted);
}
.gated:not(:disabled):active {
  transform: scale(0.98);
}
.gated:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.gated .lock {
  font-size: 11px;
  opacity: 0.6;
}
.totals {
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.totals .row {
  display: flex;
  justify-content: space-between;
  font-size: 13px;
  color: var(--muted);
}
.totals .row.credit-row {
  color: var(--warn);
  font-weight: 650;
}
.totals .row.credit-row.disc {
  color: var(--accent);
}
.totals .row.grand {
  margin-top: 4px;
  padding-top: 9px;
  border-top: 1px dashed var(--line-strong);
}
.totals .row.grand span:first-child {
  font-size: 15px;
  color: var(--ink);
  font-weight: 700;
}
.totals .row.grand b {
  font-size: 24px;
  font-weight: 850;
  letter-spacing: -0.02em;
}
.foot-actions {
  display: grid;
  grid-template-columns: 1fr;
  gap: 8px;
}
.foot-secondary {
  display: grid;
  grid-template-columns: 1fr;
  gap: 8px;
}
/* With "En espera" present, park + send sit side by side under Cobrar. */
.foot-secondary.split {
  grid-template-columns: 1fr 1fr;
}
.btn {
  border: none;
  cursor: pointer;
  border-radius: 12px;
  font-weight: 750;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 9px;
}
.btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.btn-cobrar {
  background: var(--accent);
  color: var(--accent-ink);
  padding: 17px 18px;
  font-size: 18px;
  letter-spacing: -0.01em;
  box-shadow: 0 10px 22px -12px color-mix(in srgb, var(--accent) 80%, transparent);
}
.btn-cobrar:not(:disabled):hover {
  filter: brightness(1.04);
}
.btn-cobrar:not(:disabled):active {
  transform: translateY(1px);
}
.btn-cobrar .amt {
  margin-left: auto;
  font-weight: 850;
}
.btn-ghost {
  background: var(--panel-2);
  color: var(--muted);
  border: 1px solid var(--line);
  padding: 12px 14px;
  font-size: 14px;
}
.btn-ghost:not(:disabled):hover {
  color: var(--ink);
  border-color: var(--line-strong);
}
</style>
