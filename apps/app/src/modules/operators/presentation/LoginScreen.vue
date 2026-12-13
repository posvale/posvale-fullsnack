<script setup lang="ts">
// The seller login. Full-bleed, two panels:
//   · LEFT  — grid de vendedores. A passwordless seller's tile logs in directly;
//             a seller with a password pre-selects, then the keypad validates it.
//   · RIGHT — a "control de presencia" block reserved as a stub (clock-in lands
//             here later), then the numeric keypad. A password identifies its
//             seller on its own — no tile tap needed.
import { ref } from "vue";
import { useTheme } from "../../../lib/theme";
import { hasPassword, type Operator } from "../../operators/domain/model/operator";
import { operatorColor, operatorInitials } from "./colors";
import { useOperatorSession } from "./view-models/useOperatorSession";
import Numpad from "./Numpad.vue";

const { toggle: toggleTheme } = useTheme();
const { roster, businessDay, loginByPin, loginById } = useOperatorSession();

const pin = ref("");
const selectedOp = ref<Operator | null>(null);
const errorMsg = ref("");
const shake = ref(false);

function onSeller(operator: Operator): void {
  if (!hasPassword(operator)) {
    loginById(operator.id); // passwordless → straight in
    return;
  }
  // Toggle pre-selection of a password seller; the keypad then validates it.
  selectedOp.value =
    selectedOp.value?.id === operator.id ? null : operator;
  pin.value = "";
  errorMsg.value = "";
}

async function submit(): Promise<void> {
  if (!pin.value.length) return;
  const ok = await loginByPin(pin.value, selectedOp.value?.id);
  if (ok) return; // the shell swaps to the app on success
  errorMsg.value = "Contraseña incorrecta";
  shake.value = true;
  window.setTimeout(() => {
    pin.value = "";
    errorMsg.value = "";
    shake.value = false;
  }, 460);
}
</script>

<template>
  <div class="login-screen">
    <header class="login-head">
      <div class="brand">
        <span class="mark" aria-hidden="true"></span>
        <span class="brand-name">Posvale</span>
        <span class="brand-sub">Vendedores</span>
      </div>
      <div class="spacer"></div>
      <span class="chip">
        <span class="dot"></span> Día <b class="num">{{ businessDay }}</b>
      </span>
      <button
        class="icon-btn"
        type="button"
        aria-label="Cambiar tema"
        @click="toggleTheme"
      >
        ◐
      </button>
    </header>

    <div class="login-body">
      <section class="seller-wrap">
        <div class="panel-label">Vendedores</div>
        <div class="seller-grid">
          <button
            v-for="o in roster"
            :key="o.id"
            class="seller"
            type="button"
            :aria-selected="selectedOp?.id === o.id"
            @click="onSeller(o)"
          >
            <span class="s-av" :style="{ background: operatorColor(o.id) }">
              {{ operatorInitials(o.name) }}
              <span v-if="o.level === 'supervisor'" class="star" aria-hidden="true">★</span>
            </span>
            <span class="s-info">
              <span class="s-name">{{ o.name }}</span>
              <span class="s-meta">
                <span class="s-lvl" :class="{ sup: o.level === 'supervisor' }">
                  {{ o.level === "supervisor" ? "Supervisor" : "Operador" }}
                </span>
              </span>
              <span v-if="hasPassword(o)" class="s-pass">🔒 Con contraseña</span>
              <span v-else class="s-pass s-nopass">Entrada directa</span>
            </span>
          </button>
        </div>
      </section>

      <aside class="login-side">
        <div class="presence">
          <div class="panel-label">Control de presencia</div>
          <div class="presence-btns">
            <button type="button" disabled>⏱ Entrada</button>
            <button type="button" disabled>⏹ Salida</button>
          </div>
          <div class="soon">Próximamente</div>
        </div>

        <div class="pw-area">
          <div class="who-line" :class="{ bad: errorMsg }">
            <template v-if="errorMsg">{{ errorMsg }}</template>
            <template v-else-if="selectedOp">
              <b>{{ selectedOp.name }}</b> · introduce tu contraseña
            </template>
            <template v-else>Introduce tu contraseña</template>
          </div>
          <div class="pin-display" :class="{ err: shake }">
            <template v-if="pin.length">
              <span v-for="i in pin.length" :key="i" class="d"></span>
            </template>
            <span v-else class="ph">· · · ·</span>
          </div>
          <Numpad v-model="pin" :max-length="6" enter @submit="submit" />
        </div>
      </aside>
    </div>
  </div>
</template>

<style scoped>
.login-screen {
  position: fixed;
  inset: 0;
  z-index: 100;
  background: var(--bg);
  display: grid;
  grid-template-rows: auto 1fr;
}

.login-head {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 14px 20px;
  border-bottom: 1px solid var(--line);
  background: var(--panel);
}
.brand {
  display: flex;
  align-items: center;
  gap: 10px;
}
.mark {
  width: 26px;
  height: 26px;
  border-radius: 8px;
  background: var(--accent);
  box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--accent-ink) 55%, transparent);
}
.brand-name {
  font-size: 19px;
  font-weight: 800;
  letter-spacing: -0.01em;
}
.brand-sub {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  color: var(--faint);
}
.spacer {
  flex: 1;
}
.chip {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 7px 12px;
  border-radius: 999px;
  background: var(--panel-2);
  border: 1px solid var(--line);
  font-size: 13px;
  color: var(--muted);
  white-space: nowrap;
}
.chip b {
  color: var(--ink);
  font-weight: 700;
}
.chip .dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--accent);
}
.icon-btn {
  width: 38px;
  height: 38px;
  border-radius: 999px;
  border: 1px solid var(--line-strong);
  background: var(--panel-2);
  color: var(--muted);
  font-size: 17px;
  cursor: pointer;
  display: grid;
  place-items: center;
}

.login-body {
  min-height: 0;
  display: grid;
  grid-template-columns: 1fr 340px;
}

.seller-wrap {
  padding: 22px 24px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
}
.panel-label {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--faint);
  margin-bottom: 14px;
}
.seller-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 12px;
  align-content: start;
}
.seller {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 12px;
  padding: 16px;
  border-radius: var(--radius);
  border: 1px solid var(--line);
  background: var(--panel);
  cursor: pointer;
  text-align: left;
  min-height: 120px;
  transition:
    transform 0.1s,
    border-color 0.1s;
}
.seller:hover {
  border-color: var(--line-strong);
}
.seller:active {
  transform: scale(0.98);
}
.seller[aria-selected="true"] {
  border-color: var(--accent);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--accent) 35%, transparent);
}
.s-av {
  width: 46px;
  height: 46px;
  border-radius: 12px;
  display: grid;
  place-items: center;
  color: #fff;
  font-weight: 800;
  font-size: 17px;
  position: relative;
}
.s-av .star {
  position: absolute;
  right: -5px;
  bottom: -5px;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: var(--warn);
  color: #fff;
  font-size: 10px;
  display: grid;
  place-items: center;
  border: 2px solid var(--panel);
}
.s-info {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.s-name {
  font-weight: 700;
  font-size: 15.5px;
}
.s-meta {
  display: flex;
  align-items: center;
  gap: 7px;
}
.s-lvl {
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--faint);
}
.s-lvl.sup {
  color: var(--warn);
}
.s-pass {
  font-size: 11px;
  color: var(--faint);
  margin-top: 2px;
}
.s-nopass {
  color: var(--accent);
  font-weight: 700;
}

.login-side {
  border-left: 1px solid var(--line);
  background: var(--panel);
  display: flex;
  flex-direction: column;
  padding: 20px 20px 24px;
}
.presence {
  border: 1px dashed var(--line-strong);
  border-radius: var(--radius);
  padding: 14px;
  margin-bottom: 18px;
  background: var(--panel-2);
}
.presence .panel-label {
  margin-bottom: 10px;
}
.presence-btns {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}
.presence-btns button {
  padding: 11px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--line);
  background: var(--panel);
  color: var(--muted);
  font-weight: 700;
  font-size: 13px;
  cursor: not-allowed;
  opacity: 0.8;
}
.presence .soon {
  text-align: center;
  font-size: 11px;
  color: var(--faint);
  margin-top: 9px;
  font-weight: 600;
}

.pw-area {
  display: flex;
  flex-direction: column;
  margin-top: auto;
}
.who-line {
  text-align: center;
  min-height: 20px;
  margin-bottom: 8px;
  font-size: 13.5px;
  color: var(--muted);
  font-weight: 600;
}
.who-line b {
  color: var(--ink);
}
.who-line.bad {
  color: var(--danger);
}
.pin-display {
  height: 52px;
  border-radius: 13px;
  border: 1px solid var(--line-strong);
  background: var(--panel-2);
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  margin-bottom: 12px;
}
.pin-display .d {
  width: 13px;
  height: 13px;
  border-radius: 50%;
  background: var(--ink);
  opacity: 0.85;
}
.pin-display .ph {
  color: var(--faint);
  font-size: 13px;
  font-weight: 600;
}
.pin-display.err {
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
  .pin-display.err {
    animation: none;
  }
}

@media (max-width: 820px) {
  .login-body {
    grid-template-columns: 1fr;
  }
  .login-side {
    border-left: none;
    border-top: 1px solid var(--line);
  }
}
</style>
