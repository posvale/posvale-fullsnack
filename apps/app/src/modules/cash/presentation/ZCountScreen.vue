<script setup lang="ts">
// The Z / arqueo count screen (ticket 08 §3–§9) — the prototype-beat surface of
// this ticket, realized in the running app. Full-screen so the operator counts the
// drawer without distraction. Denomination entry is a
// tap-a-denomination → key-its-count-on-the-shared-numpad flow (one at a time).
//   1. open-tabs acknowledge (§5) — open/partial-paid tables + venue-wide held
//      sales never block, but the operator ticks that they carry forward;
//   2. the denomination grid (§3) — tap a coin/note, key its quantity → declaredCents;
//   3. reconciliation (§4/§10) — declared vs expected vs variance (cash-only), with
//      info-only takings-by-method; hidden under a blind count (supervisor reconciles);
//   4. keep/withdraw float (§9) — keep the next fondo, the rest is a cash_out{to_safe}.
// Cutting a Z is ungated (§10). The kept float carries into the next open.
import { computed, ref, watch } from "vue";
import { euro } from "../../../lib/money";
import Numpad from "../../operators/presentation/Numpad.vue";
import {
  DENOMINATIONS,
  floatWithdrawal,
  sumDenoms,
} from "../domain/model/cash-session";
import { useCashSession } from "./view-models/useCashSession";

const {
  zOpen,
  blindCount,
  expectedCents,
  cashReceiptsCents,
  cardReceiptsCents,
  standardFloatCents,
  openTabs,
  closeZ,
  cutZ,
} = useCashSession();

// Coins are the €0,01–€2 pieces (≤ 200c), notes the €5–€500 bills.
const COINS = DENOMINATIONS.filter((d) => d <= 200);
const NOTES = DENOMINATIONS.filter((d) => d > 200);

/** Compact denomination label: 1→"1c" … 50→"50c", 100→"1 €" … 50000→"500 €". */
function denomLabel(cents: number): string {
  return cents < 100 ? `${cents}c` : `${cents / 100} €`;
}

const counts = ref<Record<number, number>>({});
// The denomination the numpad is currently keying (one at a time).
const selected = ref<number>(NOTES[NOTES.length - 1] ?? DENOMINATIONS[0] ?? 0);
const keepStr = ref("");
const acknowledged = ref(false);

const declaredCents = computed(() => sumDenoms(counts.value));
const keepCents = computed(() => Number(keepStr.value || "0"));
const withdrawalCents = computed(() =>
  floatWithdrawal(declaredCents.value, keepCents.value),
);
const varianceCents = computed(() => declaredCents.value - expectedCents.value);

// The selected denomination's count as a numpad string ("" when 0, so the first
// keypress starts a fresh number rather than appending to a leading zero).
const selectedCount = computed(() => counts.value[selected.value] ?? 0);
const selectedCountStr = computed(() =>
  selectedCount.value === 0 ? "" : String(selectedCount.value),
);

// The open-tabs acknowledge is required only when tabs are actually standing.
const needsAck = computed(() => !openTabs.value.isEmpty);
const canCut = computed(() => !needsAck.value || acknowledged.value);

// Reset the count each time the screen opens; pre-fill the keep with the standard.
watch(zOpen, (open) => {
  if (open) {
    counts.value = {};
    selected.value = NOTES[NOTES.length - 1] ?? DENOMINATIONS[0] ?? 0;
    keepStr.value = String(standardFloatCents.value);
    acknowledged.value = false;
  }
});

function onCount(raw: string): void {
  const n = Math.max(0, Math.floor(Number(raw) || 0));
  counts.value = { ...counts.value, [selected.value]: n };
}

function confirm(): void {
  if (!canCut.value) return;
  void cutZ({ denoms: counts.value, keepCents: keepCents.value });
}
</script>

<template>
  <div v-if="zOpen" class="z-screen">
    <header class="z-head">
      <div class="z-title">
        <h1>Cortar Z · Arqueo</h1>
        <p>Toca una denominación y teclea cuántas hay.</p>
      </div>
      <button class="cancel" type="button" @click="closeZ">Cancelar</button>
    </header>

    <div class="z-body">
      <!-- LEFT: the denomination grid + takings -->
      <section class="count-col">
        <div v-if="needsAck" class="tabs-banner">
          <div class="tabs-txt">
            <b>Ventas abiertas al cortar</b>
            <span>
              {{ openTabs.tableCount }} mesa(s) · {{ openTabs.heldCount }} venta(s)
              abierta(s) · {{ euro(openTabs.outstandingCents) }} pendiente
            </span>
          </div>
          <label class="ack">
            <input v-model="acknowledged" type="checkbox" />
            <span>Continúan abiertas y pasan a la siguiente sesión</span>
          </label>
        </div>

        <div class="denom-group">
          <h3>Monedas</h3>
          <div class="denom-grid">
            <button
              v-for="d in COINS"
              :key="d"
              class="denom"
              :class="{ on: selected === d, filled: (counts[d] ?? 0) > 0 }"
              type="button"
              @click="selected = d"
            >
              <span class="denom-lbl">{{ denomLabel(d) }}</span>
              <span class="denom-cnt">{{ counts[d] ?? 0 }}</span>
              <span class="denom-sub">{{ euro(d * (counts[d] ?? 0)) }}</span>
            </button>
          </div>
        </div>

        <div class="denom-group">
          <h3>Billetes</h3>
          <div class="denom-grid">
            <button
              v-for="d in NOTES"
              :key="d"
              class="denom"
              :class="{ on: selected === d, filled: (counts[d] ?? 0) > 0 }"
              type="button"
              @click="selected = d"
            >
              <span class="denom-lbl">{{ denomLabel(d) }}</span>
              <span class="denom-cnt">{{ counts[d] ?? 0 }}</span>
              <span class="denom-sub">{{ euro(d * (counts[d] ?? 0)) }}</span>
            </button>
          </div>
        </div>

        <div class="takings">
          <h4>Recaudación (informativo)</h4>
          <div class="tk-row">
            <span>Efectivo</span><b>{{ euro(cashReceiptsCents) }}</b>
          </div>
          <div class="tk-row">
            <span>Tarjeta · Bizum</span><b>{{ euro(cardReceiptsCents) }}</b>
          </div>
        </div>
      </section>

      <!-- RIGHT: keypad for the selected denomination + reconciliation + float + cut -->
      <aside class="recon-col">
        <div class="counting">
          <div class="counting-head">
            <span class="c-lbl">Contando</span>
            <span class="c-denom">{{ denomLabel(selected) }}</span>
            <span class="c-count">{{ selectedCount }} <small>uds</small></span>
          </div>
          <Numpad
            :model-value="selectedCountStr"
            :max-length="4"
            @update:model-value="onCount"
          />
        </div>

        <div class="recon">
          <div class="recon-row big">
            <span>Declarado</span>
            <b>{{ euro(declaredCents) }}</b>
          </div>

          <template v-if="!blindCount">
            <div class="recon-row">
              <span>Esperado en efectivo</span>
              <b>{{ euro(expectedCents) }}</b>
            </div>
            <div
              class="recon-row variance"
              :class="{
                over: varianceCents > 0,
                under: varianceCents < 0,
                ok: varianceCents === 0,
              }"
            >
              <span>Variación</span>
              <b>
                {{ varianceCents === 0 ? "Cuadra" : "" }}
                {{ varianceCents > 0 ? "Sobran " : "" }}
                {{ varianceCents < 0 ? "Faltan " : "" }}
                {{ varianceCents !== 0 ? euro(Math.abs(varianceCents)) : "" }}
              </b>
            </div>
          </template>
          <div v-else class="blind-note">
            Recuento a ciegas — el supervisor verá la conciliación.
          </div>
        </div>

        <div class="float">
          <h4>Fondo para la próxima sesión</h4>
          <div class="float-in">
            <button type="button" @click="keepStr = String(Math.max(0, keepCents - 500))">
              −
            </button>
            <div class="float-val">{{ euro(keepCents) }}</div>
            <button type="button" @click="keepStr = String(keepCents + 500)">+</button>
          </div>
          <p class="float-note">
            Se retira <b>{{ euro(withdrawalCents) }}</b> a caja fuerte (guardar saldo
            de apertura).
          </p>
        </div>

        <button class="cut" type="button" :disabled="!canCut" @click="confirm">
          Cortar Z
        </button>
        <p v-if="needsAck && !acknowledged" class="cut-hint">
          Marca las ventas abiertas para continuar.
        </p>
      </aside>
    </div>
  </div>
</template>

<style scoped>
.z-screen {
  position: fixed;
  inset: 0;
  z-index: 210;
  display: flex;
  flex-direction: column;
  background: var(--bg);
}
.z-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 24px;
  border-bottom: 1px solid var(--line);
  background: var(--panel);
}
.z-title h1 {
  margin: 0;
  font-size: 20px;
  font-weight: 800;
  letter-spacing: -0.01em;
}
.z-title p {
  margin: 3px 0 0;
  color: var(--muted);
  font-size: 13px;
}
.cancel {
  height: 42px;
  padding: 0 18px;
  border: 1px solid var(--line-strong);
  border-radius: 11px;
  background: var(--panel-2);
  color: var(--ink);
  font-weight: 700;
  font-size: 14px;
  cursor: pointer;
}
.cancel:hover {
  border-color: var(--muted);
}
.z-body {
  flex: 1;
  display: grid;
  grid-template-columns: 1fr 380px;
  gap: 0;
  overflow: hidden;
}
.count-col {
  overflow-y: auto;
  padding: 20px 24px;
}
.tabs-banner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 16px;
  margin-bottom: 18px;
  border: 1px solid var(--warn);
  background: var(--warn-soft);
  border-radius: 14px;
}
.tabs-txt {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.tabs-txt b {
  font-size: 14px;
  color: var(--ink);
}
.tabs-txt span {
  font-size: 12.5px;
  color: var(--muted);
}
.ack {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  font-weight: 600;
  color: var(--ink);
  cursor: pointer;
}
.ack input {
  width: 18px;
  height: 18px;
  accent-color: var(--accent);
}
.denom-group {
  margin-bottom: 18px;
}
.denom-group h3 {
  margin: 0 0 10px;
  font-size: 12px;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.07em;
  color: var(--faint);
}
.denom-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
  gap: 10px;
}
.denom {
  display: grid;
  grid-template-columns: 1fr auto;
  grid-template-rows: auto auto;
  align-items: center;
  gap: 2px 8px;
  padding: 10px 13px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--panel);
  cursor: pointer;
  text-align: left;
}
.denom:hover {
  border-color: var(--line-strong);
}
.denom.filled {
  background: var(--panel-2);
}
.denom.on {
  border-color: var(--accent);
  box-shadow: 0 0 0 1px var(--accent);
}
.denom-lbl {
  font-size: 15px;
  font-weight: 800;
  color: var(--ink);
  font-variant-numeric: tabular-nums;
}
.denom-cnt {
  grid-row: 1 / 3;
  grid-column: 2;
  align-self: center;
  min-width: 34px;
  text-align: center;
  font-size: 22px;
  font-weight: 800;
  color: var(--ink);
  font-variant-numeric: tabular-nums;
}
.denom:not(.filled) .denom-cnt {
  color: var(--faint);
}
.denom-sub {
  grid-column: 1;
  font-size: 12px;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}
.recon-col {
  border-left: 1px solid var(--line);
  background: var(--panel);
  padding: 18px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.counting {
  border: 1px solid var(--line);
  border-radius: 14px;
  padding: 12px 14px 14px;
  background: var(--panel-2);
}
.counting-head {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin-bottom: 12px;
}
.counting-head .c-lbl {
  font-size: 12px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--faint);
}
.counting-head .c-denom {
  font-size: 20px;
  font-weight: 800;
  color: var(--accent);
  font-variant-numeric: tabular-nums;
}
.counting-head .c-count {
  margin-left: auto;
  font-size: 22px;
  font-weight: 800;
  color: var(--ink);
  font-variant-numeric: tabular-nums;
}
.counting-head .c-count small {
  font-size: 12px;
  font-weight: 600;
  color: var(--muted);
}
.recon {
  border: 1px solid var(--line);
  border-radius: 14px;
  padding: 12px 16px;
  background: var(--panel-2);
}
.recon-row {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  padding: 5px 0;
  font-size: 14px;
  color: var(--muted);
}
.recon-row b {
  color: var(--ink);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.recon-row.big {
  font-size: 15px;
}
.recon-row.big b {
  font-size: 24px;
  font-weight: 800;
  letter-spacing: -0.02em;
}
.recon-row.variance {
  margin-top: 4px;
  padding-top: 10px;
  border-top: 1px solid var(--line);
}
.recon-row.variance b {
  font-size: 17px;
  font-weight: 800;
}
.recon-row.variance.over b {
  color: var(--warn);
}
.recon-row.variance.under b {
  color: var(--danger);
}
.recon-row.variance.ok b {
  color: var(--accent);
}
.blind-note {
  padding: 8px 2px 2px;
  font-size: 13px;
  color: var(--warn);
  font-weight: 600;
}
.takings {
  margin-top: 4px;
  padding: 12px 14px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--panel);
  max-width: 320px;
}
.takings h4,
.float h4 {
  margin: 0 0 8px;
  font-size: 12px;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--faint);
}
.tk-row {
  display: flex;
  justify-content: space-between;
  padding: 4px 0;
  font-size: 13.5px;
  color: var(--muted);
}
.tk-row b {
  color: var(--ink);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.float-in {
  display: grid;
  grid-template-columns: 44px 1fr 44px;
  gap: 8px;
  align-items: center;
}
.float-in button {
  height: 44px;
  border: 1px solid var(--line-strong);
  border-radius: 10px;
  background: var(--panel-2);
  color: var(--ink);
  font-size: 20px;
  font-weight: 700;
  cursor: pointer;
}
.float-in button:active {
  transform: scale(0.96);
}
.float-val {
  text-align: center;
  font-size: 20px;
  font-weight: 800;
  color: var(--ink);
  font-variant-numeric: tabular-nums;
}
.float-note {
  margin: 8px 0 0;
  font-size: 12.5px;
  color: var(--muted);
}
.float-note b {
  color: var(--ink);
}
.cut {
  height: 56px;
  margin-top: auto;
  border: 1px solid transparent;
  border-radius: 14px;
  background: var(--accent);
  color: var(--accent-ink);
  font-size: 17px;
  font-weight: 800;
  cursor: pointer;
}
.cut:hover {
  filter: brightness(1.05);
}
.cut:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.cut:active {
  transform: scale(0.99);
}
.cut-hint {
  margin: 0;
  text-align: center;
  font-size: 12px;
  color: var(--warn);
}

@media (max-width: 860px) {
  .z-body {
    grid-template-columns: 1fr;
    overflow-y: auto;
  }
  .recon-col {
    border-left: none;
    border-top: 1px solid var(--line);
  }
}
</style>
