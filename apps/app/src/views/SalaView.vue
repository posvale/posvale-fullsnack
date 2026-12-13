<script setup lang="ts">
// The Sala home — the floor plan the terminal opens on. A thin view over the
// shared `useServiceSession`: zone tabs pick the plan, tables sit at absolute
// grid coordinates coloured by service state, and tapping one opens its venta
// screen (the connected loop). Ports floor-plan-sala.html 1:1; all live state
// (orders, occupancy) comes from the session, so a Cerrar mesa reflects here on
// return. Renders inside the app's TouchShell stage.
import { computed, onMounted, ref } from "vue";
import { euro } from "../lib/money";
import {
  type ServiceTable,
  useServiceSession,
} from "../modules/floor/presentation/view-models/useServiceSession";

const { zones, tables, load, openTable } = useServiceSession();
const activeZone = ref<string>("");

onMounted(async () => {
  await load();
  if (!activeZone.value) activeZone.value = zones.value[0]?.id ?? "";
});

const activeZoneName = computed(
  () => zones.value.find((z) => z.id === activeZone.value)?.name ?? "",
);

const zoneTables = computed(() =>
  tables.value.filter((t) => t.zone === activeZone.value),
);

/** The plan canvas grows to hold its tables plus a 30px margin (proto sizing). */
const planStyle = computed(() => {
  let maxX = 0;
  let maxY = 0;
  for (const t of zoneTables.value) {
    maxX = Math.max(maxX, t.x + t.w);
    maxY = Math.max(maxY, t.y + t.h);
  }
  return { width: `${maxX + 30}px`, height: `${maxY + 30}px` };
});

/** Per-zone occupancy tally for the footer — mirrors the proto's `salaFoot`. */
const tally = computed(() => {
  let free = 0;
  let occupied = 0;
  let bill = 0;
  let seated = 0;
  let capacity = 0;
  for (const t of zoneTables.value) {
    capacity += t.seats;
    if (t.state === "free") {
      free += 1;
    } else {
      seated += t.seats;
      if (t.state === "bill") bill += 1;
      else occupied += 1;
    }
  }
  return { count: zoneTables.value.length, free, occupied, bill, seated, capacity };
});

/** Running total of a table's order, in cents. */
function tableTotal(t: ServiceTable): number {
  return t.order.reduce((sum, l) => sum + l.unit * l.qty, 0);
}

function tableClass(t: ServiceTable): Record<string, boolean> {
  return {
    [t.state]: true,
    round: t.shape === "circle",
    small: t.w < 76,
  };
}
</script>

<template>
  <section class="sala">
    <div class="sala-head">
      <div class="zonetabs" role="tablist">
        <button
          v-for="z in zones"
          :key="z.id"
          class="zone"
          type="button"
          role="tab"
          :aria-selected="z.id === activeZone"
          @click="activeZone = z.id"
        >
          {{ z.name }}
        </button>
      </div>
      <div class="spacer"></div>
      <div class="legend">
        <span class="lg"><span class="sw free"></span> Libre</span>
        <span class="lg"><span class="sw occ"></span> Ocupada</span>
        <span class="lg"><span class="sw bill"></span> Cuenta pedida</span>
      </div>
    </div>

    <div class="plan-scroll">
      <div class="plan" :data-zone="activeZoneName" :style="planStyle">
        <button
          v-for="t in zoneTables"
          :key="t.code"
          class="tbl"
          :class="tableClass(t)"
          type="button"
          :style="{
            left: `${t.x}px`,
            top: `${t.y}px`,
            width: `${t.w}px`,
            height: `${t.h}px`,
          }"
          @click="openTable(t.code)"
        >
          <span v-if="t.merged" class="merge">unida</span>
          <span class="code">{{ t.code }}</span>
          <template v-if="t.state === 'free'">
            <span class="pax num">{{ t.seats }} pax</span>
            <span class="state">Libre</span>
          </template>
          <template v-else>
            <span class="amt num">{{ euro(tableTotal(t)) }}</span>
            <span v-if="t.state === 'bill'" class="badge">Cuenta</span>
            <span v-else class="since">{{ t.since }}</span>
          </template>
        </button>
      </div>
    </div>

    <div class="sala-foot">
      <span><b class="num">{{ tally.count }}</b> mesas</span>
      <span><b class="num">{{ tally.free }}</b> libres</span>
      <span><b class="num">{{ tally.occupied }}</b> ocupadas</span>
      <span><b class="num">{{ tally.bill }}</b> con cuenta pedida</span>
      <span class="seated">
        <b class="num">{{ tally.seated }}</b> / {{ tally.capacity }} comensales
      </span>
    </div>
  </section>
</template>

<style scoped>
.num {
  font-variant-numeric: tabular-nums;
}

.sala {
  height: 100%;
  display: grid;
  grid-template-rows: auto 1fr auto;
  min-height: 0;
}

.sala-head {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 12px 18px;
  border-bottom: 1px solid var(--line);
  background: var(--panel);
  flex-wrap: wrap;
}
.zonetabs {
  display: flex;
  gap: 6px;
  background: var(--panel-2);
  padding: 4px;
  border-radius: 12px;
  border: 1px solid var(--line);
}
.zone {
  border: none;
  background: transparent;
  padding: 9px 16px;
  border-radius: 9px;
  cursor: pointer;
  font-weight: 650;
  font-size: 14px;
  color: var(--muted);
}
.zone:hover {
  color: var(--ink);
}
.zone[aria-selected="true"] {
  background: var(--panel);
  color: var(--ink);
  box-shadow: var(--tap);
  font-weight: 750;
}
.spacer {
  flex: 1;
}
.legend {
  display: flex;
  gap: 14px;
  align-items: center;
  flex-wrap: wrap;
}
.lg {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 12.5px;
  color: var(--muted);
}
.lg .sw {
  width: 14px;
  height: 14px;
  border-radius: 5px;
  border: 1.5px solid var(--line-strong);
}
.lg .sw.free {
  background: var(--panel);
  border-style: dashed;
}
.lg .sw.occ {
  background: var(--panel-2);
  border-style: solid;
}
.lg .sw.bill {
  background: var(--warn-soft);
  border-color: var(--warn);
}

.plan-scroll {
  min-height: 0;
  overflow: auto;
  padding: 26px;
  display: grid;
  place-items: start center;
}
.plan {
  position: relative;
  background-image:
    linear-gradient(var(--line) 1px, transparent 1px),
    linear-gradient(90deg, var(--line) 1px, transparent 1px);
  background-size: 40px 40px;
  background-position: -1px -1px;
  border: 1px solid var(--line);
  border-radius: 16px;
}
.plan::before {
  content: attr(data-zone);
  position: absolute;
  top: 12px;
  left: 16px;
  font-size: 12px;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  color: var(--faint);
}

.tbl {
  position: absolute;
  cursor: pointer;
  background: var(--panel);
  border: 1.6px solid var(--line-strong);
  border-radius: 12px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  padding: 6px;
  text-align: center;
  box-shadow: var(--tap);
  transition:
    transform 0.07s ease,
    border-color 0.12s ease;
  overflow: hidden;
  color: var(--ink);
}
.tbl:hover {
  border-color: var(--ink);
}
.tbl:active {
  transform: scale(0.98);
}
.tbl.round {
  border-radius: 50%;
}
.tbl .code {
  font-size: 16px;
  font-weight: 800;
  letter-spacing: -0.01em;
  line-height: 1;
}
.tbl .pax {
  font-size: 11px;
  color: var(--faint);
}
.tbl .amt {
  font-size: 12.5px;
  font-weight: 800;
}
.tbl .since {
  font-size: 10.5px;
  color: var(--muted);
}
.tbl.free {
  border-style: dashed;
}
.tbl.free .code {
  color: var(--muted);
}
.tbl.free .state {
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--faint);
}
.tbl.occupied {
  background: var(--panel-2);
}
.tbl.bill {
  background: var(--warn-soft);
  border-color: var(--warn);
}
.tbl.bill .badge {
  font-size: 9.5px;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--warn);
  background: color-mix(in srgb, var(--warn) 16%, transparent);
  padding: 1px 6px;
  border-radius: 5px;
}
.tbl .merge {
  position: absolute;
  top: 5px;
  right: 7px;
  font-size: 9px;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--muted);
}
.tbl.small .pax,
.tbl.small .since {
  display: none;
}
.tbl.small .code {
  font-size: 14px;
}

.sala-foot {
  padding: 10px 18px;
  border-top: 1px solid var(--line);
  background: var(--panel);
  display: flex;
  gap: 20px;
  font-size: 13px;
  color: var(--muted);
  flex-wrap: wrap;
}
.sala-foot b {
  color: var(--ink);
}
.sala-foot .seated {
  margin-left: auto;
}
</style>
