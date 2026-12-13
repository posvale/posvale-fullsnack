<script setup lang="ts">
// The caja hub (ticket 08) — opened from the shell's cash chip. Mounted once in
// the shell like the supervisor gate. Two faces:
//   - drawer CLOSED → the explicit one-tap open (§9), pre-filled with the carried
//     float (or the venue's standard float) and editable on the keypad;
//   - drawer OPEN → the day's cash summary (expected hidden under a blind count,
//     §10) plus the three acts: cash movement (§6), no-sale drawer (§6,
//     supervisor-gated) and Cortar Z · Arqueo (§3, ungated).
import { computed, ref, watch } from "vue";
import { euro } from "../../../lib/money";
import Numpad from "../../operators/presentation/Numpad.vue";
import { useCashSession } from "./view-models/useCashSession";

const {
  menuOpen,
  isOpen,
  openingFloatCents,
  cashReceiptsCents,
  movementInCents,
  movementOutCents,
  expectedCents,
  blindCount,
  nextFloatCents,
  closeMenu,
  openSession,
  openMovement,
  openDrawerNoSale,
  openZ,
} = useCashSession();

// Float being confirmed on the open form (cents as a keypad string).
const floatStr = ref("");
const floatCents = computed(() => Number(floatStr.value || "0"));

// Reset the pre-filled float each time the menu opens on a closed drawer.
watch(menuOpen, (open) => {
  if (open && !isOpen.value) floatStr.value = String(nextFloatCents.value);
});
</script>

<template>
  <div v-if="menuOpen" class="modal-overlay" @click.self="closeMenu">
    <div class="card">
      <div class="card-head">
        <div class="title-row">
          <h2>Caja</h2>
          <span class="pill" :class="{ on: isOpen }">{{
            isOpen ? "Abierta" : "Cerrada"
          }}</span>
        </div>
        <button class="x" type="button" aria-label="Cerrar" @click="closeMenu">
          ✕
        </button>
      </div>

      <!-- CLOSED: explicit one-tap open (§9) -->
      <div v-if="!isOpen" class="card-body">
        <p class="lead">Abre la caja para empezar a vender.</p>
        <div class="amount">
          <span class="amount-lbl">Fondo de apertura</span>
          <span class="amount-val">{{ euro(floatCents) }}</span>
        </div>
        <Numpad :model-value="floatStr" :max-length="6" @update:model-value="floatStr = $event" />
        <p class="hint">Sugerido: {{ euro(nextFloatCents) }}</p>
        <button class="btn primary" type="button" @click="openSession(floatCents)">
          Abrir caja
        </button>
      </div>

      <!-- OPEN: summary + acts -->
      <div v-else class="card-body">
        <dl class="summary">
          <div class="row">
            <dt>Fondo de apertura</dt>
            <dd>{{ euro(openingFloatCents) }}</dd>
          </div>
          <div class="row">
            <dt>Ventas en efectivo</dt>
            <dd>{{ euro(cashReceiptsCents) }}</dd>
          </div>
          <div class="row">
            <dt>Entradas de caja</dt>
            <dd>{{ euro(movementInCents) }}</dd>
          </div>
          <div class="row">
            <dt>Salidas de caja</dt>
            <dd>−{{ euro(movementOutCents) }}</dd>
          </div>
          <div class="row total">
            <dt>Efectivo esperado</dt>
            <dd v-if="!blindCount">{{ euro(expectedCents) }}</dd>
            <dd v-else class="blind">Recuento a ciegas</dd>
          </div>
        </dl>

        <div class="acts">
          <button class="btn ghost" type="button" @click="openMovement">
            <span class="ico">💶</span> Movimiento de caja
          </button>
          <button class="btn ghost" type="button" @click="openDrawerNoSale">
            <span class="ico">🗄️</span> Cajón sin venta
            <span class="lock" aria-hidden="true">🔒</span>
          </button>
          <button class="btn primary" type="button" @click="openZ">
            <span class="ico">🧾</span> Cortar Z · Arqueo
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.modal-overlay {
  position: fixed;
  inset: 0;
  z-index: 200;
  display: grid;
  place-items: center;
  padding: 20px;
  background: color-mix(in srgb, var(--bg) 82%, transparent);
  backdrop-filter: blur(3px);
}
.card {
  width: 100%;
  max-width: 440px;
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: 20px;
  box-shadow: var(--shadow);
  overflow: hidden;
}
.card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 18px 20px 12px;
}
.title-row {
  display: flex;
  align-items: center;
  gap: 10px;
}
.card-head h2 {
  margin: 0;
  font-size: 19px;
  font-weight: 800;
  letter-spacing: -0.01em;
}
.pill {
  font-size: 11px;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  padding: 3px 9px;
  border-radius: 999px;
  color: var(--danger);
  background: var(--danger-soft);
}
.pill.on {
  color: var(--accent);
  background: var(--accent-soft);
}
.x {
  border: none;
  background: transparent;
  color: var(--muted);
  font-size: 16px;
  cursor: pointer;
  padding: 4px 8px;
  border-radius: 8px;
}
.x:hover {
  background: var(--panel-2);
  color: var(--ink);
}
.card-body {
  padding: 4px 20px 22px;
}
.lead {
  margin: 0 0 14px;
  text-align: center;
  color: var(--muted);
  font-size: 14px;
}
.amount {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  margin-bottom: 14px;
}
.amount-lbl {
  font-size: 12px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--faint);
}
.amount-val {
  font-size: 34px;
  font-weight: 800;
  letter-spacing: -0.02em;
  color: var(--ink);
  font-variant-numeric: tabular-nums;
}
.hint {
  margin: 12px 0 4px;
  text-align: center;
  font-size: 12.5px;
  color: var(--faint);
}
.summary {
  margin: 6px 0 18px;
  padding: 12px 14px;
  border: 1px solid var(--line);
  border-radius: 14px;
  background: var(--panel-2);
}
.summary .row {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  padding: 5px 0;
  font-size: 14px;
  color: var(--muted);
}
.summary .row dt {
  margin: 0;
}
.summary .row dd {
  margin: 0;
  color: var(--ink);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.summary .row.total {
  margin-top: 6px;
  padding-top: 10px;
  border-top: 1px solid var(--line);
}
.summary .row.total dt {
  font-weight: 800;
  color: var(--ink);
}
.summary .row.total dd {
  font-weight: 800;
  font-size: 17px;
}
.summary .row.total dd.blind {
  font-size: 13px;
  font-weight: 700;
  color: var(--warn);
}
.acts {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.btn {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  height: 52px;
  padding: 0 16px;
  border-radius: 13px;
  font-weight: 700;
  font-size: 15px;
  cursor: pointer;
}
.btn .ico {
  font-size: 17px;
}
.btn .lock {
  margin-left: auto;
  font-size: 13px;
  opacity: 0.7;
}
.btn.primary {
  justify-content: center;
  border: 1px solid transparent;
  background: var(--accent);
  color: var(--accent-ink);
}
.btn.primary:hover {
  filter: brightness(1.05);
}
.btn.ghost {
  border: 1px solid var(--line-strong);
  background: var(--panel-2);
  color: var(--ink);
}
.btn.ghost:hover {
  border-color: var(--muted);
}
.btn:active {
  transform: scale(0.99);
}
</style>
