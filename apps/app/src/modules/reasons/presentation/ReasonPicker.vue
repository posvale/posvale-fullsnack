<script setup lang="ts">
// The reason-picker modal — the visible half of `useReasonPicker`. Mounted once
// in the shell; renders whenever an act needs a reason of some kind. Presentational
// only: it lists the seeded kind-filtered catalog and hands back the chosen row.
import { euro } from "../../../lib/money";
import type { Reason } from "../domain/model/reason";
import { useReasonPicker } from "./view-models/useReasonPicker";

const { pending, select, confirm, cancel } = useReasonPicker();

const KIND_TITLE: Record<string, string> = {
  discount: "Motivo del descuento",
  void: "Motivo de la anulación",
  waste: "Motivo de la merma",
};

/** The value hint shown on a discount reason (none for void/waste). */
function reasonHint(reason: Reason): string {
  if (reason.kind !== "discount") return "";
  if (reason.value === 0) return "importe";
  const base =
    reason.valueType === "percent" ? `${reason.value} %` : euro(reason.value);
  return reason.modifiable ? `hasta −${base}` : `−${base}`;
}
</script>

<template>
  <div v-if="pending" class="modal-overlay">
    <div class="card">
      <div class="card-head">
        <h2>{{ KIND_TITLE[pending.kind] ?? "Motivo" }}</h2>
        <p>Queda registrado en auditoría</p>
      </div>
      <div class="card-body">
        <div class="reasons">
          <button
            v-for="r in pending.reasons"
            :key="r.id"
            class="reason"
            type="button"
            :aria-selected="pending.selectedId === r.id"
            @click="select(r.id)"
          >
            <span class="r-lbl">{{ r.label }}</span>
            <span v-if="reasonHint(r)" class="r-val num">{{ reasonHint(r) }}</span>
          </button>
        </div>
        <div class="row-btns">
          <button class="btn" type="button" @click="cancel">Cancelar</button>
          <button
            class="btn primary"
            type="button"
            :disabled="!pending.selectedId"
            @click="confirm"
          >
            Confirmar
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
  padding: 20px 22px 14px;
  text-align: center;
}
.card-head h2 {
  margin: 0;
  font-size: 18px;
  font-weight: 800;
  letter-spacing: -0.01em;
}
.card-head p {
  margin: 5px 0 0;
  color: var(--muted);
  font-size: 13.5px;
}
.card-body {
  padding: 4px 22px 22px;
}
.reasons {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.reason {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 13px 14px;
  border-radius: 12px;
  border: 1px solid var(--line);
  background: var(--panel-2);
  cursor: pointer;
  text-align: left;
}
.reason:hover {
  border-color: var(--line-strong);
}
.reason[aria-selected="true"] {
  border-color: var(--accent);
  background: var(--accent-soft);
}
.r-lbl {
  font-weight: 700;
}
.r-val {
  font-size: 12.5px;
  font-weight: 700;
  color: var(--muted);
}
.reason[aria-selected="true"] .r-val {
  color: var(--accent);
}
.row-btns {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
  margin-top: 14px;
}
.btn {
  height: 50px;
  border-radius: 13px;
  border: 1px solid var(--line-strong);
  background: var(--panel-2);
  color: var(--ink);
  font-weight: 700;
  font-size: 15px;
  cursor: pointer;
}
.btn:hover {
  border-color: var(--muted);
}
.btn.primary {
  background: var(--accent);
  color: var(--accent-ink);
  border-color: transparent;
}
.btn.primary:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
</style>
