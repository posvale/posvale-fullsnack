<script setup lang="ts">
// The ticket sheet — the printed thermal receipt shown after a tender confirms.
// Ports the proto's `#ticketOverlay` + `showTicket` (sell-tender-terminal.html:433,
// 777): a fixed 300px monospace receipt on white REGARDLESS of theme (it mimics
// paper), with the POSVALE header, lines + modifier sub-rows, VAT rows, TOTAL,
// payment + change, the boxed local operation number, the non-fiscal note and a
// barcode. Reads a frozen `TenderReceipt` snapshot; "Reimprimir" / "Nuevo pedido"
// are emitted upward (the view-model clears the pane for the next round).
import { computed } from "vue";
import { euro } from "../../../lib/money";
import type { TenderReceipt } from "../../order/domain/model/tender";

const props = defineProps<{
  open: boolean;
  receipt: TenderReceipt | null;
}>();

defineEmits<{
  reprint: [];
  newOrder: [];
  close: [];
}>();

/** Print timestamp, dd/mm/yyyy hh:mm — evaluated once when the ticket renders. */
const stamp = computed(() => {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()}` +
    `  ${pad(now.getHours())}:${pad(now.getMinutes())}`
  );
});

/** VAT rows, one per rate ascending — mirrors the pane and proto receipt. */
const vatRows = computed(() => {
  const byRate = props.receipt?.totals.taxByRate ?? {};
  return Object.keys(byRate)
    .map(Number)
    .sort((a, b) => a - b)
    .map((rate) => ({ rate, vat: byRate[rate] ?? 0 }));
});

const payLabel = computed(() =>
  props.receipt?.method === "card" ? "Tarjeta" : "Efectivo",
);
</script>

<template>
  <div class="overlay" :class="{ open }" @click.self="$emit('close')">
    <div
      v-if="open && receipt"
      class="sheet"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ticketTitle"
    >
      <div class="sheet-head">
        <div>
          <h2 id="ticketTitle">Ticket impreso</h2>
          <div class="sub">Copia para el cliente</div>
        </div>
        <button class="close" type="button" aria-label="Cerrar" @click="$emit('close')">
          ✕
        </button>
      </div>

      <div class="sheet-body">
        <div class="ticket">
          <div class="r-center r-brand">POSVALE</div>
          <div class="r-center r-muted">Restaurante · {{ receipt.code }}</div>
          <div class="r-center r-muted">Calle Ejemplo 1 · Ciudad Ficticia · B-00000000</div>
          <div class="r-sep"></div>
          <div class="r-muted">{{ stamp }}{{ receipt.server ? ` · ${receipt.server}` : "" }}</div>
          <div class="r-sep"></div>

          <template v-for="l in receipt.lines" :key="l.key">
            <div class="r-line">
              <span class="r-q num">{{ l.qty }}×</span>
              <span class="r-n">{{ l.name }}</span>
              <span class="num">{{ euro(l.unit * l.qty) }}</span>
            </div>
            <div v-if="l.mods.length" class="r-sub">{{ l.mods.join(" · ") }}</div>
          </template>

          <div class="r-sep"></div>
          <div v-for="r in vatRows" :key="r.rate" class="r-line">
            <span class="r-n r-muted">IVA {{ r.rate }}%</span>
            <span class="num r-muted">{{ euro(r.vat) }}</span>
          </div>
          <div class="r-total">
            <span>TOTAL</span><span class="num">{{ euro(receipt.totals.total) }}</span>
          </div>
          <template v-if="(receipt.tip?.amountCents ?? 0) > 0">
            <div class="r-line">
              <span class="r-n">Propina</span>
              <span class="num">{{ euro(receipt.tip!.amountCents) }}</span>
            </div>
            <div class="r-total">
              <span>A PAGAR</span>
              <span class="num">{{ euro(receipt.totals.total + receipt.tip!.amountCents) }}</span>
            </div>
          </template>

          <div class="r-sep"></div>
          <div class="r-line">
            <span class="r-n">{{ payLabel }}</span>
            <span class="num">{{ euro(receipt.givenCents) }}</span>
          </div>
          <div v-if="receipt.method === 'cash'" class="r-line">
            <span class="r-n">Cambio</span>
            <span class="num">{{ euro(receipt.changeCents) }}</span>
          </div>

          <div class="r-num">Nº {{ receipt.localNumber }}</div>
          <div class="r-center r-muted r-fine">
            Número operativo Posvale.<br />Factura fiscal emitida por el proveedor.
          </div>
          <div class="r-barcode" aria-hidden="true"></div>
          <div class="r-center r-muted r-fine">{{ receipt.localNumber }}</div>
          <div class="r-center r-muted r-thanks">¡Gracias por su visita!</div>
        </div>
      </div>

      <div class="modal-foot">
        <button class="btn btn-ghost" type="button" @click="$emit('reprint')">
          Reimprimir
        </button>
        <button class="btn btn-cobrar" type="button" @click="$emit('newOrder')">
          Nuevo pedido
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
  z-index: 40;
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
  max-width: 390px;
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
/* The ticket body sits on panel-2 so the white paper reads as printed. */
.sheet-body {
  padding: 18px;
  overflow-y: auto;
  background: var(--panel-2);
}

/* The receipt is deliberately theme-independent: white paper, ink text. */
.ticket {
  background: #fff;
  color: #16130f;
  width: 300px;
  margin: 0 auto;
  font-family: ui-monospace, "SFMono-Regular", "Menlo", "Consolas", monospace;
  font-size: 12.5px;
  line-height: 1.5;
  padding: 18px 20px 26px;
  box-shadow: 0 10px 30px -14px rgba(0, 0, 0, 0.5);
  border-radius: 3px;
}
.r-center {
  text-align: center;
}
.r-brand {
  font-size: 16px;
  font-weight: 800;
  letter-spacing: 0.04em;
}
.r-muted {
  color: #6a655c;
}
.r-fine {
  font-size: 11px;
}
.r-thanks {
  margin-top: 8px;
}
.r-sep {
  border-top: 1px dashed #b9b2a6;
  margin: 10px 0;
}
.r-line {
  display: flex;
  justify-content: space-between;
  gap: 8px;
}
.r-line .r-q {
  width: 22px;
  flex: none;
}
.r-line .r-n {
  flex: 1;
}
.r-sub {
  color: #6a655c;
  padding-left: 22px;
  font-size: 11.5px;
}
.r-total {
  display: flex;
  justify-content: space-between;
  font-size: 15px;
  font-weight: 800;
}
.r-num {
  text-align: center;
  font-size: 15px;
  font-weight: 800;
  letter-spacing: 0.12em;
  padding: 8px;
  border: 1.5px solid #16130f;
  border-radius: 4px;
  margin: 12px 0 8px;
}
.r-barcode {
  height: 34px;
  margin: 10px auto 4px;
  width: 80%;
  background: repeating-linear-gradient(
    90deg,
    #16130f 0 2px,
    transparent 2px 4px,
    #16130f 4px 5px,
    transparent 5px 9px
  );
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
  padding: 14px 18px;
  font-size: 16px;
}
.btn-cobrar:hover {
  filter: brightness(1.04);
}
@media (prefers-reduced-motion: reduce) {
  .overlay.open,
  .sheet {
    animation: none;
  }
}
</style>
