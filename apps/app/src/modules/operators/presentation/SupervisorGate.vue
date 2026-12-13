<script setup lang="ts">
// The supervisor-PIN override modal — the visible half of `useSupervisorGate`.
// Mounted once in the shell; renders whenever a gated act by a plain operator is
// pending. A supervisor types their 4-digit PIN and it auto-submits; on success
// the calling act continues with the actor/on-behalf split. Cancel aborts.
import type { GatedAction } from "../domain/model/operator";
import { useSupervisorGate } from "./view-models/useSupervisorGate";
import Numpad from "./Numpad.vue";

const { pending, submitPin, cancel } = useSupervisorGate();

const LABELS: Record<GatedAction, { title: string; verb: string }> = {
  void: { title: "Anular línea", verb: "anular" },
  discount: { title: "Descuento", verb: "descontar" },
  comp: { title: "Invitar línea", verb: "invitar" },
  drawer_open: { title: "Abrir cajón", verb: "abrir el cajón" },
};

function onPin(value: string): void {
  if (!pending.value) return;
  pending.value.pin = value;
  if (value.length === 4) void submitPin(value);
}
</script>

<template>
  <div v-if="pending" class="modal-overlay">
    <div class="card">
      <div class="card-head">
        <h2>{{ LABELS[pending.action].title }} · requiere supervisor</h2>
        <p>
          <b>{{ pending.operatorName }}</b> (operador) no puede
          {{ LABELS[pending.action].verb }}. Un supervisor debe autorizar.
        </p>
      </div>
      <div class="card-body">
        <div class="who-line" :class="{ bad: pending.error }">
          {{ pending.error ? "Ese PIN no es de un supervisor" : "PIN de supervisor" }}
        </div>
        <div class="pin-dots" :class="{ err: pending.error }">
          <span
            v-for="i in 4"
            :key="i"
            class="d"
            :class="{ on: i <= pending.pin.length }"
          ></span>
        </div>
        <Numpad
          :model-value="pending.pin"
          :max-length="4"
          @update:model-value="onPin"
        />
        <button class="btn cancel" type="button" @click="cancel">Cancelar</button>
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
  padding: 20px 22px 14px;
  text-align: center;
}
.card-head h2 {
  margin: 0;
  font-size: 18px;
  font-weight: 800;
  letter-spacing: -0.01em;
  text-wrap: balance;
}
.card-head p {
  margin: 6px 0 0;
  color: var(--muted);
  font-size: 13.5px;
}
.card-body {
  padding: 4px 22px 22px;
}
.who-line {
  text-align: center;
  min-height: 20px;
  margin-bottom: 4px;
  font-size: 13.5px;
  color: var(--muted);
  font-weight: 600;
}
.who-line.bad {
  color: var(--danger);
}
.pin-dots {
  display: flex;
  justify-content: center;
  gap: 14px;
  padding: 8px 0 16px;
}
.pin-dots .d {
  width: 15px;
  height: 15px;
  border-radius: 50%;
  border: 2px solid var(--line-strong);
}
.pin-dots .d.on {
  background: var(--accent);
  border-color: var(--accent);
}
.pin-dots.err .d {
  border-color: var(--danger);
  animation: shake 0.34s;
}
@keyframes shake {
  0%,
  100% {
    transform: translateX(0);
  }
  20% {
    transform: translateX(-7px);
  }
  40% {
    transform: translateX(7px);
  }
  60% {
    transform: translateX(-5px);
  }
  80% {
    transform: translateX(5px);
  }
}
@media (prefers-reduced-motion: reduce) {
  .pin-dots.err .d {
    animation: none;
  }
}
.btn.cancel {
  width: 100%;
  height: 50px;
  margin-top: 12px;
  border-radius: 13px;
  border: 1px solid var(--line-strong);
  background: var(--panel-2);
  color: var(--ink);
  font-weight: 700;
  font-size: 15px;
  cursor: pointer;
}
.btn.cancel:hover {
  border-color: var(--muted);
}
</style>
