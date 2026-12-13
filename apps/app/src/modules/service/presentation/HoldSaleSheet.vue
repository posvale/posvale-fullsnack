<script setup lang="ts">
// "Poner en espera" — the name-and-set-aside dialog (ticket 07). Parking a sale
// and opening a tab are the SAME act: give the sale a free-text alias and it
// becomes a held sale on the venue-wide "Ventas abiertas" list, recoverable by
// name from any till. A free act — no supervisor, no reason, no audit. Pure
// presentation: it captures the alias and emits it up; the session persists.
import { euro } from "../../../lib/money";
import { nextTick, ref, watch } from "vue";

const props = defineProps<{
  open: boolean;
  /** A pre-fill: a held sale keeps its existing alias; a fresh direct sale is "". */
  suggested: string;
  /** The running total, shown for context. */
  total: number;
}>();

const emit = defineEmits<{
  /** Confirm the hold under this alias (may be blank → the session defaults it). */
  confirm: [name: string];
  close: [];
}>();

const name = ref("");
const input = ref<HTMLInputElement | null>(null);

// Re-seed + focus the field each time the dialog opens.
watch(
  () => props.open,
  async (open) => {
    if (!open) return;
    name.value = props.suggested;
    await nextTick();
    input.value?.focus();
    input.value?.select();
  },
);

function confirm(): void {
  emit("confirm", name.value.trim());
}
</script>

<template>
  <div class="overlay" :class="{ open }" @click.self="$emit('close')">
    <div
      v-if="open"
      class="sheet"
      role="dialog"
      aria-modal="true"
      aria-labelledby="holdTitle"
    >
      <div class="sheet-head">
        <div>
          <h2 id="holdTitle">Poner en espera</h2>
          <div class="sub">Cuenta abierta · {{ euro(total) }}</div>
        </div>
        <button class="close" type="button" aria-label="Cerrar" @click="$emit('close')">
          ✕
        </button>
      </div>

      <div class="sheet-body">
        <label class="fld">
          <span class="lbl">Nombre de la cuenta</span>
          <input
            ref="input"
            v-model="name"
            class="name"
            type="text"
            placeholder="Barra 3, Terraza Pili, Juan…"
            autocomplete="off"
            @keyup.enter="confirm"
          />
        </label>
        <p class="hint">
          Se guarda en <b>Ventas abiertas</b> y se recupera por nombre desde
          cualquier terminal.
        </p>
      </div>

      <div class="sheet-foot">
        <button class="btn ghost" type="button" @click="$emit('close')">
          Cancelar
        </button>
        <button class="btn primary" type="button" @click="confirm">
          ⏸ Guardar en espera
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
  z-index: 48;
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
  max-width: 440px;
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
  margin-top: 3px;
  font-size: 12.5px;
  color: var(--muted);
}
.close {
  width: 36px;
  height: 36px;
  border-radius: 10px;
  border: 1px solid var(--line);
  background: var(--panel-2);
  color: var(--muted);
  font-size: 15px;
  cursor: pointer;
}
.close:hover {
  color: var(--ink);
  border-color: var(--line-strong);
}
.sheet-body {
  padding: 18px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.fld {
  display: flex;
  flex-direction: column;
  gap: 7px;
}
.fld .lbl {
  font-size: 13px;
  font-weight: 700;
  color: var(--muted);
}
.name {
  width: 100%;
  padding: 14px 16px;
  border-radius: 12px;
  border: 1.5px solid var(--line-strong);
  background: var(--panel-2);
  color: var(--ink);
  font-size: 18px;
  font-weight: 650;
}
.name:focus {
  outline: none;
  border-color: var(--accent);
  box-shadow: 0 0 0 3px var(--accent-soft);
}
.hint {
  margin: 0;
  font-size: 12.5px;
  color: var(--faint);
  line-height: 1.4;
}
.hint b {
  color: var(--muted);
}
.sheet-foot {
  padding: 14px 18px;
  border-top: 1px solid var(--line);
  display: grid;
  grid-template-columns: 1fr 1.4fr;
  gap: 10px;
}
.btn {
  border: none;
  cursor: pointer;
  border-radius: 12px;
  font-weight: 750;
  font-size: 15px;
  padding: 14px 16px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
}
.btn.ghost {
  background: var(--panel-2);
  color: var(--muted);
  border: 1px solid var(--line);
}
.btn.ghost:hover {
  color: var(--ink);
  border-color: var(--line-strong);
}
.btn.primary {
  background: var(--accent);
  color: var(--accent-ink);
}
.btn.primary:hover {
  filter: brightness(1.04);
}
.btn.primary:active {
  transform: translateY(1px);
}
</style>
