<script setup lang="ts">
// The cash-movement sheet (ticket 08 §6) — one signed primitive: money in or out
// of the drawer with a category and an optional free note, emitted as a
// `cash_in`/`cash_out` audit event (no parallel log, no reason catalog). A
// withdrawal to the safe (`to_safe`) is the sangría — the reserved seam for the
// deferred multi-terminal safe-box (§7).
import { computed, ref, watch } from "vue";
import { euro } from "../../../lib/money";
import type { CashCategory } from "../domain/model/cash-movement";
import Numpad from "../../operators/presentation/Numpad.vue";
import { useCashSession } from "./view-models/useCashSession";

const { movementOpen, closeMovement, recordMovement } = useCashSession();

const CATEGORIES: { id: CashCategory; label: string }[] = [
  { id: "to_safe", label: "A caja fuerte" },
  { id: "to_supplier", label: "A proveedor" },
  { id: "change", label: "Cambio" },
  { id: "other", label: "Otro" },
];

const direction = ref<"in" | "out">("out");
const category = ref<CashCategory>("to_safe");
const amountStr = ref("");
const note = ref("");
const amountCents = computed(() => Number(amountStr.value || "0"));

// Reset the form each time the sheet opens (sangría is the common default).
watch(movementOpen, (open) => {
  if (open) {
    direction.value = "out";
    category.value = "to_safe";
    amountStr.value = "";
    note.value = "";
  }
});

function confirm(): void {
  if (amountCents.value <= 0) return;
  void recordMovement({
    direction: direction.value,
    amountCents: amountCents.value,
    category: category.value,
    note: note.value.trim() || undefined,
  });
}
</script>

<template>
  <div v-if="movementOpen" class="modal-overlay" @click.self="closeMovement">
    <div class="card">
      <div class="card-head">
        <h2>Movimiento de caja</h2>
        <button class="x" type="button" aria-label="Cerrar" @click="closeMovement">
          ✕
        </button>
      </div>
      <div class="card-body">
        <div class="seg">
          <button
            class="seg-btn"
            :class="{ on: direction === 'out' }"
            type="button"
            @click="direction = 'out'"
          >
            Salida −
          </button>
          <button
            class="seg-btn"
            :class="{ on: direction === 'in' }"
            type="button"
            @click="direction = 'in'"
          >
            Entrada +
          </button>
        </div>

        <div class="cats">
          <button
            v-for="c in CATEGORIES"
            :key="c.id"
            class="cat"
            :class="{ on: category === c.id }"
            type="button"
            @click="category = c.id"
          >
            {{ c.label }}
          </button>
        </div>

        <div class="amount" :class="direction">
          <span class="amount-lbl">Importe</span>
          <span class="amount-val">
            {{ direction === "out" ? "−" : "+" }}{{ euro(amountCents) }}
          </span>
        </div>
        <Numpad :model-value="amountStr" :max-length="6" @update:model-value="amountStr = $event" />

        <input
          v-model="note"
          class="note"
          type="text"
          maxlength="80"
          placeholder="Nota (opcional) — p. ej. repartidor, cambio…"
        />

        <button
          class="btn primary"
          type="button"
          :disabled="amountCents <= 0"
          @click="confirm"
        >
          Registrar movimiento
        </button>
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
  max-width: 420px;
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
.card-head h2 {
  margin: 0;
  font-size: 18px;
  font-weight: 800;
  letter-spacing: -0.01em;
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
.seg {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
  padding: 4px;
  background: var(--panel-2);
  border: 1px solid var(--line);
  border-radius: 12px;
  margin-bottom: 12px;
}
.seg-btn {
  height: 42px;
  border: none;
  border-radius: 9px;
  background: transparent;
  color: var(--muted);
  font-weight: 700;
  font-size: 14.5px;
  cursor: pointer;
}
.seg-btn.on {
  background: var(--panel);
  color: var(--ink);
  box-shadow: var(--shadow);
}
.cats {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  margin-bottom: 14px;
}
.cat {
  height: 42px;
  border: 1px solid var(--line);
  border-radius: 11px;
  background: var(--panel-2);
  color: var(--muted);
  font-weight: 700;
  font-size: 13.5px;
  cursor: pointer;
}
.cat:hover {
  border-color: var(--line-strong);
}
.cat.on {
  border-color: var(--accent);
  background: var(--accent-soft);
  color: var(--accent);
}
.amount {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  margin-bottom: 12px;
}
.amount-lbl {
  font-size: 12px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--faint);
}
.amount-val {
  font-size: 32px;
  font-weight: 800;
  letter-spacing: -0.02em;
  font-variant-numeric: tabular-nums;
  color: var(--ink);
}
.amount.out .amount-val {
  color: var(--danger);
}
.amount.in .amount-val {
  color: var(--accent);
}
.note {
  width: 100%;
  height: 46px;
  margin-top: 12px;
  padding: 0 14px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--panel-2);
  color: var(--ink);
  font-size: 14px;
}
.note::placeholder {
  color: var(--faint);
}
.note:focus {
  outline: none;
  border-color: var(--accent);
}
.btn.primary {
  width: 100%;
  height: 52px;
  margin-top: 14px;
  border: 1px solid transparent;
  border-radius: 13px;
  background: var(--accent);
  color: var(--accent-ink);
  font-weight: 700;
  font-size: 15px;
  cursor: pointer;
}
.btn.primary:hover {
  filter: brightness(1.05);
}
.btn.primary:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
.btn.primary:active {
  transform: scale(0.99);
}
</style>
