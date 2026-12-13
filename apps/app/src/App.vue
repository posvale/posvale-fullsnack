<script setup lang="ts">
import { computed, onMounted } from "vue";
import { useRoute } from "vue-router";
import { router } from "./router";
import TouchShell from "./components/TouchShell.vue";
import { useServiceSession } from "./modules/floor/presentation/view-models/useServiceSession";
import { useOperatorSession } from "./modules/operators/presentation/view-models/useOperatorSession";
import { useIdleLogout } from "./modules/operators/presentation/view-models/useIdleLogout";
import { useCashSession } from "./modules/cash/presentation/view-models/useCashSession";
import {
  homeRoute,
  offersDirectSale,
  offersTableService,
} from "./modules/terminal/domain/model/terminal";
import LoginScreen from "./modules/operators/presentation/LoginScreen.vue";
import OperatorStrip from "./modules/operators/presentation/OperatorStrip.vue";
import SupervisorGate from "./modules/operators/presentation/SupervisorGate.vue";
import ReasonPicker from "./modules/reasons/presentation/ReasonPicker.vue";
import CashSessionChip from "./modules/cash/presentation/CashSessionChip.vue";
import CashMenu from "./modules/cash/presentation/CashMenu.vue";
import CashMovementSheet from "./modules/cash/presentation/CashMovementSheet.vue";
import ZCountScreen from "./modules/cash/presentation/ZCountScreen.vue";
import VentasAbiertasScreen from "./modules/service/presentation/VentasAbiertasScreen.vue";

// The shell's chrome is route-aware: on a venta screen (a table OR a direct/held
// sale) the brand gives way to the "‹ Sala · <label>" back-nav (which backs out
// through the session so the sale left behind is re-derived / persisted); the
// selling-mode doors + status chips ride along on every screen.
const route = useRoute();
const {
  terminal,
  currentLabel,
  currentPax,
  heldCount,
  backToSala,
  startDirectSale,
  openVentas,
  loadConfig,
} = useServiceSession();

// The operator shift-session drives the login gate, the topbar strip and the
// business-day chip (FrontRest-adoption 01/02). Loaded once here; the login
// screen blocks the app until someone is logged in (when `require_operator`).
const { requireLogin, businessDay, load: loadOperators } = useOperatorSession();
// The cash session (ticket 08) loads after operators, since the open-session
// lookup + audit stamping read the terminal id operators resolve.
const { load: loadCash } = useCashSession();
onMounted(async () => {
  await loadOperators();
  await loadCash();
  // The terminal config (ticket 07): drives the doors + the boot home. A `counter`
  // terminal boots straight into /venta rather than the Sala it has no plan for.
  await loadConfig();
  const mode = terminal.value?.sellingMode;
  if (mode && homeRoute(mode) === "venta" && (route.name === "sala" || route.path === "/")) {
    await router.replace({ name: "venta" });
  }
});
useIdleLogout();

// The venta screen chrome shows for both a table (`mesa`) and a non-table sale
// (`venta`); the label + pax come from the session, not the route.
const onSell = computed(() => route.name === "mesa" || route.name === "venta");
const sellingMode = computed(() => terminal.value?.sellingMode ?? "table-service");
/** The selling-mode doors show on counter/both terminals (ticket 07 §2). */
const showDoors = computed(() => offersDirectSale(sellingMode.value));
/** Back-nav target label — Sala when this terminal has a floor, else the counter home. */
const backLabel = computed(() =>
  offersTableService(sellingMode.value) ? "‹ Sala" : "‹ Inicio",
);
</script>

<template>
  <TouchShell>
    <template v-if="onSell" #lead>
      <div class="navleft">
        <button class="back" type="button" @click="backToSala">{{ backLabel }}</button>
        <span class="mesa">
          {{ currentLabel }}<span v-if="currentPax">· {{ currentPax }} pax</span>
        </span>
      </div>
    </template>

    <!-- Selling-mode doors (ticket 07): reachable from Sala AND from a venta
         screen. Hidden on a pure table-service terminal. -->
    <template v-if="showDoors" #nav>
      <button class="door" type="button" @click="startDirectSale">
        <span aria-hidden="true">＋</span> Venta directa
      </button>
      <button class="door" type="button" @click="openVentas">
        <span aria-hidden="true">🧾</span> Ventas abiertas
        <b v-if="heldCount" class="door-badge num">{{ heldCount }}</b>
      </button>
    </template>

    <template #chips>
      <span class="chip">
        <span class="dot"></span> Día <b class="num">{{ businessDay }}</b>
      </span>
      <CashSessionChip />
      <OperatorStrip />
    </template>

    <RouterView />
  </TouchShell>

  <!-- Full-screen seller login gate (blocks the app while login is required and
       nobody is active); the reusable supervisor gate + reason picker mount once. -->
  <LoginScreen v-if="requireLogin" />
  <SupervisorGate />
  <ReasonPicker />

  <!-- The cash surface (ticket 08): the caja menu, movement sheet and full-screen
       Z all mount once here and open from the shell's cash chip. -->
  <CashMenu />
  <CashMovementSheet />
  <ZCountScreen />

  <!-- Ventas abiertas (ticket 07): the venue-wide held-sale list, opened from the
       top-bar door; recovering a row routes into the venta screen. -->
  <VentasAbiertasScreen />
</template>

<style scoped>
.navleft {
  display: flex;
  align-items: center;
  gap: 12px;
}
.back {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 9px 14px 9px 10px;
  border-radius: 10px;
  border: 1px solid var(--line);
  background: var(--panel-2);
  cursor: pointer;
  font-weight: 700;
  font-size: 14px;
  color: var(--ink);
}
.back:hover {
  border-color: var(--line-strong);
}
.back:active {
  transform: scale(0.98);
}
.mesa {
  font-size: 18px;
  font-weight: 800;
  letter-spacing: -0.01em;
}
.mesa span {
  font-size: 13px;
  font-weight: 600;
  color: var(--muted);
  margin-left: 6px;
}

/* Selling-mode doors (ticket 07) — sit beside the brand/back-nav. */
.door {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 9px 13px;
  border-radius: 10px;
  border: 1px solid var(--line-strong);
  background: var(--panel-2);
  color: var(--ink);
  font-weight: 700;
  font-size: 13.5px;
  cursor: pointer;
  white-space: nowrap;
}
.door:hover {
  border-color: var(--accent);
}
.door:active {
  transform: scale(0.98);
}
.door-badge {
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  border-radius: 999px;
  background: var(--accent);
  color: var(--accent-ink);
  font-size: 11px;
  font-weight: 800;
  display: inline-grid;
  place-items: center;
}
/* Doors are secondary on a narrow terminal — text collapses to the icon. */
@media (max-width: 820px) {
  .door {
    padding: 9px 11px;
    font-size: 0;
    gap: 0;
  }
  .door span[aria-hidden] {
    font-size: 15px;
  }
  .door-badge {
    font-size: 11px;
  }
}

.chip {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 6px 11px;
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
.dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--accent);
}

/* The status chips are secondary on a narrow terminal — drop them before the
   back-nav and brand. */
@media (max-width: 720px) {
  .chip {
    display: none;
  }
}
</style>
