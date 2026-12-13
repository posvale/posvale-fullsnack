<script setup lang="ts">
// The split-bill sheet (ticket 06) — the overlay reached from the tender sheet's
// "Dividir cuenta". Two setup modes, then a settle list:
//   · Por partes iguales — a stepper for N; `splitEven` shows the equal parts.
//   · Por artículo (variant A · tocar para asignar) — pick a ticket (active), then
//     tap units into it; a 🔗 Compartida bucket splits evenly; a sin-asignar guard
//     blocks continuing until every unit is placed.
// Then the sub-ticket LIST: each settles independently (own method + tip, back in
// the tender sheet); a progress bar tracks partial-paid until all settle and
// Cerrar mesa enables. Pure presentation over `useSell`'s split slice — every
// mutation is emitted upward; the shape locks (`locked`) once a ticket has paid.
import { ref, watch } from "vue";
import { euro } from "../../../lib/money";
import { SHARED } from "../../order/domain/model/split";
import type { TenderReceipt } from "../../order/domain/model/tender";

interface SubTicket {
  id: string;
  name: string;
  cents: number;
}
interface SplitUnit {
  key: string;
  name: string;
  cents: number;
  assignedTo: string | null;
}

const props = defineProps<{
  open: boolean;
  code: string;
  mode: "even" | "item" | null;
  n: number;
  units: SplitUnit[];
  subTickets: SubTicket[];
  activeTicket: string;
  unassigned: number;
  settled: Record<string, TenderReceipt>;
  paidCount: number;
  outstanding: number;
  allSettled: boolean;
  locked: boolean;
  sharedUnits: number;
  total: number;
}>();

defineEmits<{
  setMode: [mode: "even" | "item"];
  stepN: [delta: number];
  addTicket: [];
  setActive: [id: string];
  assignUnit: [key: string];
  openSub: [id: string];
  finish: [];
  close: [];
}>();

// Local step: the setup (mode + config) vs the settle list. Resets to setup each
// time the sheet opens; a settled ticket pins us on the list (can't re-shape).
const view = ref<"setup" | "list">("setup");
watch(
  () => props.open,
  (o) => {
    if (o) view.value = "setup";
  },
);
watch(
  () => props.locked,
  (l) => {
    if (l) view.value = "list";
  },
);

const SHARED_ID = SHARED;
const COLORS = ["#12715a", "#b57a1e", "#8452b5", "#2b74c2", "#b23a2e", "#2f9e8f"];
function colorOf(id: string): string {
  if (id === SHARED_ID) return "var(--faint)";
  const i = props.subTickets.findIndex((t) => t.id === id);
  return COLORS[(i < 0 ? 0 : i) % COLORS.length] as string;
}
function nameOf(id: string): string {
  if (id === SHARED_ID) return "Compartida";
  return props.subTickets.find((t) => t.id === id)?.name ?? id;
}

/** Continue to the settle list — enabled once a mode is chosen and (by-item) no
 * unit is left unassigned. */
function canContinue(): boolean {
  return props.mode === "even" || (props.mode === "item" && props.unassigned === 0);
}
</script>

<template>
  <div class="overlay" :class="{ open }" @click.self="$emit('close')">
    <div
      v-if="open"
      class="sheet"
      role="dialog"
      aria-modal="true"
      aria-labelledby="splitTitle"
    >
      <div class="sheet-head">
        <div>
          <h2 id="splitTitle">Dividir cuenta</h2>
          <div class="sub">{{ code }} · total {{ euro(total) }}</div>
        </div>
        <button class="close" type="button" aria-label="Cerrar" @click="$emit('close')">
          ✕
        </button>
      </div>

      <div class="sheet-body">
        <!-- ============ SETUP ============ -->
        <template v-if="view === 'setup'">
          <div class="modes">
            <button
              class="mode"
              type="button"
              :aria-pressed="mode === 'even'"
              @click="$emit('setMode', 'even')"
            >
              <div class="emoji">➗</div>
              <div class="t">Por partes iguales</div>
              <div class="d">La cuenta entre N comensales, a partes iguales.</div>
            </button>
            <button
              class="mode"
              type="button"
              :aria-pressed="mode === 'item'"
              @click="$emit('setMode', 'item')"
            >
              <div class="emoji">🍽️</div>
              <div class="t">Por artículo</div>
              <div class="d">Cada quien paga lo suyo; lo compartido se reparte.</div>
            </button>
          </div>

          <!-- even: stepper + preview parts -->
          <div v-if="mode === 'even'" class="even">
            <div class="nrow">
              <div class="stepper">
                <button type="button" @click="$emit('stepN', -1)">−</button>
                <span class="v num">{{ n }}</span>
                <button type="button" @click="$emit('stepN', 1)">+</button>
              </div>
              <div class="hint">{{ n }} partes · el céntimo sobrante va a los primeros</div>
            </div>
            <div class="parts">
              <div v-for="t in subTickets" :key="t.id" class="part num">
                {{ euro(t.cents) }}<span>{{ t.name }}</span>
              </div>
            </div>
          </div>

          <!-- item: variant A · tap-to-assign -->
          <div v-else-if="mode === 'item'" class="assign">
            <div class="tickets-bar">
              <button
                v-for="t in subTickets"
                :key="t.id"
                class="tk"
                type="button"
                :aria-pressed="activeTicket === t.id"
                @click="$emit('setActive', t.id)"
              >
                <div class="nm">
                  <span class="dot" :style="{ background: colorOf(t.id) }"></span>{{ t.name }}
                </div>
                <div class="am num">{{ euro(t.cents) }}</div>
              </button>
              <button
                class="tk shared"
                type="button"
                :aria-pressed="activeTicket === SHARED_ID"
                @click="$emit('setActive', SHARED_ID)"
              >
                <div class="nm">🔗 Compartida</div>
                <div class="am">{{ sharedUnits ? sharedUnits + " uds · reparte" : "—" }}</div>
              </button>
              <button
                class="tk add"
                type="button"
                :disabled="locked"
                @click="$emit('addTicket')"
              >
                + Añadir
              </button>
            </div>
            <div class="note">
              Elegí un ticket y tocá las unidades para asignarlas · tocá una asignada para
              liberarla.
            </div>
            <div class="units">
              <button
                v-for="u in units"
                :key="u.key"
                class="unit"
                type="button"
                :class="{ assigned: !!u.assignedTo, unassigned: !u.assignedTo }"
                @click="$emit('assignUnit', u.key)"
              >
                <span class="u-name">{{ u.name }}</span>
                <span
                  v-if="u.assignedTo"
                  class="badge"
                  :style="{
                    color: u.assignedTo === SHARED_ID ? 'var(--muted)' : colorOf(u.assignedTo),
                  }"
                >
                  <span
                    v-if="u.assignedTo !== SHARED_ID"
                    class="dot"
                    :style="{ background: colorOf(u.assignedTo) }"
                  ></span>
                  {{ u.assignedTo === SHARED_ID ? "🔗 Compartida" : nameOf(u.assignedTo) }}
                </span>
                <span v-else class="u-price num">{{ euro(u.cents) }} · sin asignar</span>
              </button>
            </div>
          </div>

          <div v-if="mode === 'item' && unassigned > 0" class="guard">
            ⚠️ {{ unassigned }} unidad(es) sin asignar — repartí todo para continuar.
          </div>
        </template>

        <!-- ============ SETTLE LIST ============ -->
        <template v-else>
          <div class="progress">
            <div class="lbl">
              Cobrado <b>{{ paidCount }}</b> de <b>{{ subTickets.length }}</b> · pendiente
              <b class="num">{{ euro(outstanding) }}</b>
            </div>
            <div class="bar">
              <i :style="{ width: (paidCount / subTickets.length) * 100 + '%' }"></i>
            </div>
          </div>
          <div class="note">
            Cada ticket se cobra por separado, con su método y propina. La mesa queda en
            pago parcial hasta cobrarlos todos.
          </div>
          <div class="subs">
            <button
              v-for="t in subTickets"
              :key="t.id"
              class="subrow"
              type="button"
              :disabled="!!settled[t.id]"
              @click="$emit('openSub', t.id)"
            >
              <div class="s-main">
                <div class="s-nm">
                  <span class="dot" :style="{ background: colorOf(t.id) }"></span>{{ t.name }}
                </div>
                <div v-if="settled[t.id]" class="s-tip">
                  <template v-if="(settled[t.id]!.tip?.amountCents ?? 0) > 0">
                    + {{ euro(settled[t.id]!.tip!.amountCents) }} propina ·
                  </template>
                  {{ settled[t.id]!.method === "cash" ? "efectivo" : "tarjeta" }}
                </div>
              </div>
              <div class="s-am num">{{ euro(t.cents) }}</div>
              <div class="pill" :class="settled[t.id] ? 'paid' : 'pend'">
                {{ settled[t.id] ? "✓ Cobrado" : "Cobrar" }}
              </div>
            </button>
          </div>
        </template>
      </div>

      <div class="modal-foot">
        <button
          v-if="view === 'list' && !locked"
          class="btn btn-ghost"
          type="button"
          @click="view = 'setup'"
        >
          Volver
        </button>
        <button v-else class="btn btn-ghost" type="button" @click="$emit('close')">
          {{ view === "list" ? "Cerrar" : "Volver" }}
        </button>

        <button
          v-if="view === 'setup'"
          class="btn btn-cobrar"
          type="button"
          :disabled="!canContinue()"
          @click="view = 'list'"
        >
          <span>Continuar a los tickets</span>
        </button>
        <button
          v-else
          class="btn btn-cobrar"
          type="button"
          :disabled="!allSettled"
          @click="$emit('finish')"
        >
          <span>{{ allSettled ? "Cerrar mesa" : `Faltan ${subTickets.length - paidCount}` }}</span>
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
  max-width: 520px;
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
.note {
  font-size: 12px;
  color: var(--muted);
}

/* ---- mode picker ---- */
.modes {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}
.mode {
  text-align: left;
  padding: 14px;
  border-radius: 13px;
  border: 1px solid var(--line);
  background: var(--panel-2);
  cursor: pointer;
}
.mode[aria-pressed="true"] {
  border-color: var(--accent);
  background: var(--accent-soft);
}
.mode .emoji {
  font-size: 20px;
}
.mode .t {
  font-size: 14.5px;
  font-weight: 800;
  margin-top: 5px;
}
.mode .d {
  font-size: 11.5px;
  color: var(--muted);
  margin-top: 3px;
  line-height: 1.4;
}

/* ---- even ---- */
.even {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.nrow {
  display: flex;
  align-items: center;
  gap: 14px;
}
.nrow .hint {
  font-size: 12.5px;
  color: var(--muted);
}
.stepper {
  display: inline-flex;
  align-items: center;
  border: 1px solid var(--line);
  border-radius: 11px;
  overflow: hidden;
  background: var(--panel);
}
.stepper button {
  width: 44px;
  height: 44px;
  border: none;
  background: var(--panel-2);
  font-size: 20px;
  font-weight: 800;
  color: var(--ink);
  cursor: pointer;
}
.stepper button:hover {
  background: var(--accent-soft);
}
.stepper .v {
  min-width: 54px;
  text-align: center;
  font-size: 20px;
  font-weight: 850;
}
.parts {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.part {
  padding: 10px 14px;
  border-radius: 11px;
  border: 1px solid var(--line);
  background: var(--panel-2);
  font-weight: 800;
  font-size: 14px;
}
.part span {
  display: block;
  font-size: 10.5px;
  font-weight: 650;
  color: var(--faint);
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

/* ---- item assign (variant A) ---- */
.assign {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.tickets-bar {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
.tk {
  border: 1px solid var(--line);
  background: var(--panel-2);
  border-radius: 12px;
  padding: 9px 12px;
  cursor: pointer;
  min-width: 96px;
  text-align: left;
}
.tk[aria-pressed="true"] {
  border-color: var(--accent);
  background: var(--accent-soft);
  box-shadow: 0 0 0 1px var(--accent);
}
.tk .nm {
  font-size: 13px;
  font-weight: 800;
  display: flex;
  align-items: center;
  gap: 6px;
}
.tk .am {
  font-size: 12px;
  color: var(--muted);
  margin-top: 2px;
  font-weight: 700;
}
.tk.add {
  border-style: dashed;
  color: var(--muted);
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 750;
  font-size: 13px;
  min-width: 84px;
}
.tk.add:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
.dot {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  flex: none;
  display: inline-block;
}
.units {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.unit {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 11px 12px;
  border-radius: 10px;
  border: 1px solid var(--line);
  background: var(--panel);
  cursor: pointer;
  text-align: left;
}
.unit:hover {
  border-color: var(--line-strong);
}
.unit.assigned {
  background: var(--panel-2);
}
.unit .u-name {
  font-size: 13px;
  font-weight: 650;
}
.unit .u-price {
  font-size: 11.5px;
  color: var(--warn);
  font-weight: 700;
}
.unit .badge {
  font-size: 11.5px;
  font-weight: 800;
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
.guard {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--warn-soft);
  color: var(--warn);
  font-size: 12.5px;
  font-weight: 700;
  border: 1px solid color-mix(in srgb, var(--warn) 30%, transparent);
}

/* ---- settle list ---- */
.progress {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 12px 14px;
  border-radius: 12px;
  background: var(--panel-2);
  border: 1px solid var(--line);
}
.progress .lbl {
  font-size: 12.5px;
  color: var(--muted);
}
.progress .lbl b {
  color: var(--ink);
}
.bar {
  height: 7px;
  border-radius: 999px;
  background: var(--line);
  overflow: hidden;
  flex: 1;
  max-width: 160px;
}
.bar i {
  display: block;
  height: 100%;
  background: var(--accent);
  border-radius: 999px;
  transition: width 0.2s ease;
}
.subs {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.subrow {
  display: grid;
  grid-template-columns: 1fr auto auto;
  gap: 12px;
  align-items: center;
  padding: 13px 14px;
  border-radius: 12px;
  border: 1px solid var(--line);
  background: var(--panel-2);
  cursor: pointer;
  text-align: left;
}
.subrow:not(:disabled):hover {
  border-color: var(--accent);
}
.subrow:disabled {
  cursor: default;
  opacity: 0.72;
}
.s-nm {
  font-size: 14px;
  font-weight: 800;
  display: flex;
  align-items: center;
  gap: 8px;
}
.s-tip {
  font-size: 11px;
  color: var(--faint);
  font-weight: 650;
  margin-top: 3px;
}
.s-am {
  font-size: 15px;
  font-weight: 850;
  letter-spacing: -0.01em;
}
.pill {
  font-size: 11px;
  font-weight: 800;
  padding: 5px 11px;
  border-radius: 999px;
}
.pill.pend {
  background: var(--accent);
  color: var(--accent-ink);
}
.pill.paid {
  background: var(--accent-soft);
  color: var(--accent);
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
