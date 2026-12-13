<script setup lang="ts">
// The tender sheet — the overlay the Cobrar CTA opens to settle a sale. Ports the
// proto's `#tenderOverlay` + `openTender` (sell-tender-terminal.html:413, 710):
// the big amount, the Efectivo/Tarjeta method toggle, the quick-cash grid and the
// live change box. It settles either the WHOLE order or, mid-split, one sub-ticket
// (`title`/`base` scope it). Ticket 06 adds a **Propina** block (%, importe,
// redondeo) and a **Dividir cuenta** entry (whole-order only). Pure presentation
// over the `useSell` view-model — every choice is emitted upward; card auto-settles
// at base + tip, and confirm enables once the amount covers it.
import { euro } from "../../../lib/money";
import type { TenderMethod, TipMethod } from "../../order/domain/model/tender";

/** The Propina block's view (from `useSell.tipView`). */
export interface TipView {
  method: "none" | TipMethod;
  pct: number;
  amountCents: number;
  target: number | null;
  cents: number;
  roundTargets: number[];
  roundEnabled: boolean;
}

const props = defineProps<{
  open: boolean;
  code: string;
  title: string;
  /** The amount before tip (whole-order total, or a sub-ticket's share). */
  base: number;
  /** base + tip — what the customer pays and what confirm settles. */
  due: number;
  tip: TipView;
  method: TenderMethod;
  given: number | null;
  cashOptions: number[];
  change: number | null;
  canConfirm: boolean;
  /** Whether the Dividir cuenta entry shows (whole-order tenders only). */
  canSplit: boolean;
}>();

defineEmits<{
  selectMethod: [method: TenderMethod];
  selectCash: [amount: number];
  selectTipMethod: [method: "none" | TipMethod];
  setTipPct: [pct: number];
  setTipAmount: [cents: number];
  setTipTarget: [target: number];
  split: [];
  confirm: [];
  close: [];
}>();

const PCTS = [5, 10, 15, 20];
const AMOUNTS = [100, 200, 300, 500];

/** The chip label: "Exacto" for the exact due, else the formatted amount. */
function cashLabel(amount: number): string {
  return amount === props.due ? "Exacto" : euro(amount);
}
</script>

<template>
  <div class="overlay" :class="{ open }" @click.self="$emit('close')">
    <div
      v-if="open"
      class="sheet"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tenderTitle"
    >
      <div class="sheet-head">
        <div>
          <h2 id="tenderTitle">{{ title }}</h2>
          <div class="sub">{{ code }} · Terminal B1</div>
        </div>
        <button class="close" type="button" aria-label="Cerrar" @click="$emit('close')">
          ✕
        </button>
      </div>

      <div class="sheet-body">
        <div class="tender-total">
          <div class="lbl">Total a cobrar</div>
          <div class="val num">{{ euro(due) }}</div>
          <div v-if="tip.cents > 0" class="brk num">
            {{ euro(base) }} + propina <b>{{ euro(tip.cents) }}</b>
          </div>
        </div>

        <button
          v-if="canSplit"
          class="split-btn"
          type="button"
          @click="$emit('split')"
        >
          👥 Dividir cuenta
        </button>

        <div class="methods">
          <button
            class="method"
            type="button"
            :aria-pressed="method === 'cash'"
            @click="$emit('selectMethod', 'cash')"
          >
            💶 Efectivo
          </button>
          <button
            class="method"
            type="button"
            :aria-pressed="method === 'card'"
            @click="$emit('selectMethod', 'card')"
          >
            💳 Tarjeta
          </button>
        </div>

        <div class="tip">
          <div class="tip-label">Propina</div>
          <div class="tip-methods">
            <button
              class="tip-m"
              type="button"
              :aria-pressed="tip.method === 'none'"
              @click="$emit('selectTipMethod', 'none')"
            >
              Sin propina
            </button>
            <button
              class="tip-m"
              type="button"
              :aria-pressed="tip.method === 'percent'"
              @click="$emit('selectTipMethod', 'percent')"
            >
              %
            </button>
            <button
              class="tip-m"
              type="button"
              :aria-pressed="tip.method === 'amount'"
              @click="$emit('selectTipMethod', 'amount')"
            >
              Importe
            </button>
            <button
              class="tip-m"
              type="button"
              :disabled="!tip.roundEnabled"
              :aria-pressed="tip.method === 'round'"
              @click="$emit('selectTipMethod', 'round')"
            >
              Redondeo
            </button>
          </div>
          <!-- payment-type % is deferred: no payment-methods catalog yet -->
          <button class="tip-deferred" type="button" disabled>
            Según método de pago · <span>pronto</span>
          </button>

          <div v-if="tip.method === 'percent'" class="tip-detail">
            <div class="tip-cells">
              <button
                v-for="p in PCTS"
                :key="p"
                class="tip-cell num"
                type="button"
                :aria-pressed="tip.pct === p"
                @click="$emit('setTipPct', p)"
              >
                {{ p }}%
              </button>
            </div>
            <div class="tip-note num">Propina {{ tip.pct }}% · <b>{{ euro(tip.cents) }}</b></div>
          </div>

          <div v-else-if="tip.method === 'amount'" class="tip-detail">
            <div class="tip-cells">
              <button
                v-for="a in AMOUNTS"
                :key="a"
                class="tip-cell num"
                type="button"
                :aria-pressed="tip.amountCents === a"
                @click="$emit('setTipAmount', a)"
              >
                {{ euro(a) }}
              </button>
            </div>
          </div>

          <div v-else-if="tip.method === 'round'" class="tip-detail">
            <div class="tip-cells three">
              <button
                v-for="t in tip.roundTargets"
                :key="t"
                class="tip-cell num"
                type="button"
                :aria-pressed="tip.target === t"
                @click="$emit('setTipTarget', t)"
              >
                {{ euro(t) }}
              </button>
            </div>
            <div class="tip-note">El cambio se queda como propina · cambio 0,00 €</div>
          </div>
        </div>

        <div v-if="method === 'cash' && tip.method !== 'round'" class="cash-area">
          <div class="cash-label">Entregado</div>
          <div class="cash-grid">
            <button
              v-for="opt in cashOptions"
              :key="opt"
              class="cash num"
              type="button"
              :aria-pressed="given === opt"
              @click="$emit('selectCash', opt)"
            >
              {{ cashLabel(opt) }}
            </button>
          </div>
          <div class="change-box" :class="{ pos: change != null && change > 0 }">
            <span class="cl">Cambio a devolver</span>
            <span class="cv num">{{ change == null ? "—" : euro(Math.max(0, change)) }}</span>
          </div>
        </div>

        <div class="receipt-toggle">
          <span class="switch" aria-hidden="true"></span>
          Imprimir ticket y abrir cajón
        </div>
      </div>

      <div class="modal-foot">
        <button class="btn btn-ghost" type="button" @click="$emit('close')">
          Volver
        </button>
        <button
          class="btn btn-cobrar"
          type="button"
          :disabled="!canConfirm"
          @click="$emit('confirm')"
        >
          <span>Cobrar {{ euro(due) }}</span>
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.overlay {
  position: fixed;
  inset: 0;
  background: color-mix(in srgb, #100e0b 55%, transparent);
  display: none;
  align-items: center;
  justify-content: center;
  padding: 20px;
  /* Above the split sheet (z-index 40) so a sub-ticket tender stacks on top of it. */
  z-index: 45;
  backdrop-filter: blur(2px);
}
.overlay.open {
  display: flex;
  animation: fade 0.18s ease;
}
@keyframes fade {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}
.sheet {
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: 18px;
  box-shadow: var(--shadow);
  width: 100%;
  max-width: 460px;
  max-height: 92dvh;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  animation: rise 0.22s cubic-bezier(0.2, 0.7, 0.3, 1);
}
@keyframes rise {
  from {
    transform: translateY(10px);
    opacity: 0.6;
  }
  to {
    transform: none;
    opacity: 1;
  }
}
.sheet-head {
  padding: 16px 18px;
  border-bottom: 1px solid var(--line);
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.sheet-head h2 {
  margin: 0;
  font-size: 17px;
  font-weight: 800;
  letter-spacing: -0.01em;
}
.sheet-head .sub {
  font-size: 12px;
  color: var(--faint);
  margin-top: 2px;
}
.close {
  width: 34px;
  height: 34px;
  border-radius: 9px;
  border: 1px solid var(--line);
  background: var(--panel-2);
  cursor: pointer;
  font-size: 18px;
  color: var(--muted);
}
.sheet-body {
  padding: 18px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.tender-total {
  text-align: center;
  padding: 4px 0 2px;
}
.tender-total .lbl {
  font-size: 12px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--faint);
}
.tender-total .val {
  font-size: 40px;
  font-weight: 850;
  letter-spacing: -0.03em;
  margin-top: 2px;
}
.tender-total .brk {
  font-size: 12.5px;
  color: var(--muted);
  margin-top: 3px;
}
.tender-total .brk b {
  color: var(--accent);
}

.split-btn {
  width: 100%;
  padding: 12px;
  border-radius: 11px;
  border: 1px solid var(--line-strong);
  background: var(--panel-2);
  color: var(--ink);
  font-weight: 750;
  font-size: 14px;
  cursor: pointer;
}
.split-btn:hover {
  border-color: var(--accent);
  background: var(--accent-soft);
}

.methods {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}
.method {
  padding: 12px;
  border-radius: 11px;
  border: 1px solid var(--line);
  background: var(--panel-2);
  cursor: pointer;
  font-weight: 700;
  font-size: 14px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  color: var(--muted);
}
.method[aria-pressed="true"] {
  border-color: var(--accent);
  background: var(--accent-soft);
  color: var(--ink);
}

/* ---- tip block ---------------------------------------------------------- */
.tip {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.tip-label {
  font-size: 12px;
  text-transform: uppercase;
  letter-spacing: 0.07em;
  color: var(--faint);
}
.tip-methods {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 7px;
}
.tip-m {
  padding: 10px 6px;
  border-radius: 10px;
  border: 1px solid var(--line);
  background: var(--panel-2);
  cursor: pointer;
  font-weight: 700;
  font-size: 12.5px;
  color: var(--muted);
}
.tip-m[aria-pressed="true"] {
  border-color: var(--accent);
  background: var(--accent-soft);
  color: var(--ink);
}
.tip-m:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
.tip-deferred {
  padding: 8px;
  border-radius: 9px;
  border: 1px dashed var(--line-strong);
  background: transparent;
  color: var(--faint);
  font-size: 12px;
  font-weight: 650;
  cursor: not-allowed;
}
.tip-deferred span {
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  font-size: 10px;
}
.tip-detail {
  display: flex;
  flex-direction: column;
  gap: 7px;
}
.tip-cells {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 7px;
}
.tip-cells.three {
  grid-template-columns: repeat(3, 1fr);
}
.tip-cell {
  padding: 11px 4px;
  border-radius: 10px;
  border: 1px solid var(--line);
  background: var(--panel);
  cursor: pointer;
  font-weight: 750;
  font-size: 14px;
}
.tip-cell[aria-pressed="true"] {
  border-color: var(--accent);
  background: var(--accent-soft);
}
.tip-note {
  font-size: 12px;
  color: var(--muted);
}
.tip-note b {
  color: var(--accent);
}

.cash-label {
  font-size: 12px;
  text-transform: uppercase;
  letter-spacing: 0.07em;
  color: var(--faint);
  margin-bottom: 8px;
}
.cash-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
  margin-bottom: 14px;
}
.cash {
  padding: 14px 6px;
  border-radius: 11px;
  border: 1px solid var(--line);
  background: var(--panel);
  cursor: pointer;
  font-weight: 750;
  font-size: 15px;
}
.cash:hover {
  border-color: var(--line-strong);
}
.cash[aria-pressed="true"] {
  border-color: var(--accent);
  background: var(--accent-soft);
}
.change-box {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 16px;
  border-radius: 12px;
  background: var(--panel-2);
  border: 1px solid var(--line);
}
.change-box .cl {
  font-size: 13px;
  color: var(--muted);
}
.change-box .cv {
  font-size: 24px;
  font-weight: 850;
  letter-spacing: -0.02em;
}
.change-box.pos .cv {
  color: var(--accent);
}
.receipt-toggle {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: var(--muted);
}
.switch {
  position: relative;
  width: 40px;
  height: 24px;
  border-radius: 999px;
  background: var(--accent);
  flex: none;
}
.switch::after {
  content: "";
  position: absolute;
  top: 3px;
  right: 3px;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: #fff;
}

.modal-foot {
  padding: 14px 18px;
  border-top: 1px solid var(--line);
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 10px;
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
.btn-ghost {
  background: var(--panel-2);
  color: var(--muted);
  border: 1px solid var(--line);
  padding: 14px;
  font-size: 14px;
}
.btn-ghost:hover {
  color: var(--ink);
  border-color: var(--line-strong);
}
.btn-cobrar {
  background: var(--accent);
  color: var(--accent-ink);
  padding: 15px 18px;
  font-size: 16px;
}
.btn-cobrar:not(:disabled):hover {
  filter: brightness(1.04);
}
@media (prefers-reduced-motion: reduce) {
  .overlay.open,
  .sheet {
    animation: none;
  }
}
</style>
