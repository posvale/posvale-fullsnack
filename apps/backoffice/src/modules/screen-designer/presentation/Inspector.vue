<script setup lang="ts">
// The right inspector — the selected zone's or slot's editable props, ported from
// the proto. A zone shows its size (portions of the 12-grid) and its fixed
// component's props; an action slot shows its columns and a checklist of catalog
// actions (its purpose is read-only). Every control is *controlled* (`:value` +
// `@change`) and commits through the view-model → repository, so the panel always
// reflects the store. A thin binding to the shared view-model.
import { computed } from "vue";
import type { ScreenDesignerVm } from "./useScreenDesigner";
import { slotLabel, SPAN_BOUNDS, SLOT_COLS } from "./useScreenDesigner";
import type {
  ComponentType,
  GridProps,
  RailProps,
  StatusProps,
  TicketProps,
} from "../domain/model/layout";
import { ACTION_CATALOG, PURPOSE_LABEL } from "../domain/model/action-catalog";
import ToggleRow from "./controls/ToggleRow.vue";
import SegControl from "./controls/SegControl.vue";
import Stepper from "./controls/Stepper.vue";

const props = defineProps<{ vm: ScreenDesignerVm }>();
const {
  selection,
  selectedZone,
  selectedSlot,
  zone: zoneByKey,
  toggleZone,
  toggleSlot,
  setZoneSpan,
  setZoneProps,
  setSlotColumns,
  toggleAction,
  clearSelection,
} = props.vm;

const zone = selectedZone;
const slot = selectedSlot;

const COMP_META: Record<ComponentType, { ic: string; name: string }> = {
  status: { ic: "◔", name: "Barra de estado" },
  rail: { ic: "☰", name: "Rail de categorías" },
  grid: { ic: "▦", name: "Grid de productos" },
  ticket: { ic: "🧾", name: "Panel de ticket" },
  actions: { ic: "⬛", name: "Grid de acciones" },
};

// The address of the selected slot (its parent zone + own key), or null.
const slotAddr = computed(() =>
  selection.value?.kind === "slot"
    ? { zoneKey: selection.value.zoneKey, slotKey: selection.value.slotKey }
    : null,
);
const parentZoneName = computed(() =>
  slotAddr.value ? zoneByKey(slotAddr.value.zoneKey)?.name ?? "" : "",
);

// Header / component-row facts, resolved for whichever is selected.
const compType = computed<ComponentType | null>(() =>
  slot.value ? "actions" : zone.value?.component ?? null,
);
const meta = computed(() => (compType.value ? COMP_META[compType.value] : null));
const headTitle = computed(() =>
  slot.value ? slotLabel(slot.value.key) : zone.value?.name ?? "",
);
const headSub = computed(() => {
  if (slot.value) return `Slot de acciones · ${parentZoneName.value}`;
  return `Zona · ${zone.value?.enabled ? "visible" : "oculta"}`;
});

// The top visibility toggle addresses the slot or the zone.
const visible = computed(() => (slot.value ? slot.value.enabled : zone.value?.enabled ?? false));
const visibleLabel = computed(() => (slot.value ? "Slot visible" : "Zona visible"));
const visibleHint = computed(() =>
  slot.value
    ? "Al ocultarlo, la zona recupera su sitio."
    : "Al ocultarla, las demás ocupan su sitio.",
);
function toggleVisible(): void {
  if (slotAddr.value) toggleSlot(slotAddr.value.zoneKey, slotAddr.value.slotKey);
  else if (zone.value) toggleZone(zone.value.key);
}

// Typed component props, non-null only for the matching zone (safe casts: the
// component is fixed per zone).
const statusP = computed(() =>
  zone.value?.key === "top_bar" ? (zone.value.props as StatusProps) : null,
);
const railP = computed(() =>
  zone.value?.key === "category_rail" ? (zone.value.props as RailProps) : null,
);
const gridP = computed(() =>
  zone.value?.key === "central_area" ? (zone.value.props as GridProps) : null,
);
const ticketP = computed(() =>
  zone.value?.key === "order_panel" ? (zone.value.props as TicketProps) : null,
);

const FAMILY_OPTIONS = [
  { value: "all", label: "Según categoría activa" },
  { value: "entrantes", label: "Entrantes" },
  { value: "principales", label: "Principales" },
  { value: "postres", label: "Postres" },
  { value: "bebidas", label: "Bebidas" },
];
const TILE_OPTIONS: { value: "s" | "m" | "l"; label: string }[] = [
  { value: "s", label: "S" },
  { value: "m", label: "M" },
  { value: "l", label: "L" },
];
const RAIL_POS_OPTIONS: { value: "lateral" | "top_tabs"; label: string }[] = [
  { value: "lateral", label: "Lateral" },
  { value: "top_tabs", label: "Tabs sup." },
];

// The chosen slot's catalog + count, for the actions checklist.
const catalog = computed(() => (slot.value ? ACTION_CATALOG[slot.value.purpose] : []));
const chosenCount = computed(() => slot.value?.actions.length ?? 0);
function isChosen(id: string): boolean {
  return slot.value?.actions.includes(id) ?? false;
}
function onFamilyChange(e: Event): void {
  const value = (e.target as HTMLSelectElement).value;
  setZoneProps("central_area", { family: value });
}
</script>

<template>
  <aside class="inspector">
    <!-- empty state -->
    <div v-if="!zone && !slot" class="insp-empty">
      <div class="big">👆</div>
      <p>Selecciona una zona en el lienzo o en la lista para configurar su componente.</p>
    </div>

    <template v-else>
      <div class="insp-head">
        <div class="insp-glyph">{{ meta?.ic }}</div>
        <div>
          <div class="t">{{ headTitle }}</div>
          <div class="s">{{ headSub }}</div>
        </div>
      </div>

      <div class="insp-body">
        <div class="insp-comp">
          <span class="ci">{{ meta?.ic }}</span>
          <b>{{ meta?.name }}</b>
          <span class="fixed">{{ slot ? "propósito fijo" : "componente fijo" }}</span>
        </div>

        <!-- visibility -->
        <div class="fgrp">
          <ToggleRow
            :label="visibleLabel"
            :hint="visibleHint"
            :model-value="visible"
            @change="toggleVisible"
          />
        </div>

        <!-- ============ SLOT ============ -->
        <template v-if="slot && slotAddr">
          <div class="fgrp">
            <div class="gl">Rejilla de acciones</div>
            <!-- top-bar slots are a single inline row: no columns control (the
                 canvas renders them as one row, ignoring `columns`) -->
            <div v-if="slotAddr.zoneKey === 'top_bar'" class="fnote">
              En la barra superior los botones van en una sola fila.
            </div>
            <template v-else>
              <div class="field">
                <label>Columnas</label>
                <Stepper
                  :model-value="slot.columns"
                  :min="SLOT_COLS.min"
                  :max="SLOT_COLS.max"
                  @change="setSlotColumns(slotAddr.zoneKey, slotAddr.slotKey, $event)"
                />
              </div>
              <div class="fnote">Las filas se ajustan al nº de acciones elegidas.</div>
              <div v-if="slotAddr.slotKey === 'footer'" class="fnote">
                Ocupa el ancho bajo el rail y el área central (no bajo el panel de pedido).
              </div>
            </template>
          </div>

          <div class="fgrp">
            <div class="gl">Acciones · {{ PURPOSE_LABEL[slot.purpose] }}</div>
            <div class="fnote">
              Elige qué botones muestra este slot. El propósito lo fija la zona contenedora.
            </div>
            <div class="field">
              <label>En este slot ({{ chosenCount }} elegidas)</label>
              <div class="chklist">
                <button
                  v-for="a in catalog"
                  :key="a.id"
                  class="chk"
                  :class="{ on: isChosen(a.id) }"
                  @click="toggleAction(slotAddr.zoneKey, slotAddr.slotKey, a.id)"
                >
                  <span class="cbox">{{ isChosen(a.id) ? "✓" : "" }}</span>
                  <span>{{ a.label }}</span>
                </button>
              </div>
            </div>
          </div>
        </template>

        <!-- ============ ZONE ============ -->
        <template v-else-if="zone">
          <!-- size -->
          <div class="fgrp">
            <div class="gl">Tamaño</div>

            <template v-if="zone.key === 'category_rail' && railP">
              <div class="field">
                <label>Posición</label>
                <SegControl
                  :options="RAIL_POS_OPTIONS"
                  :model-value="railP.position"
                  @change="setZoneProps('category_rail', { position: $event })"
                />
              </div>
              <div v-if="railP.position === 'lateral'" class="field">
                <label>Ancho · porciones (de 12)</label>
                <Stepper
                  :model-value="zone.span ?? SPAN_BOUNDS.category_rail!.min"
                  :min="SPAN_BOUNDS.category_rail!.min"
                  :max="SPAN_BOUNDS.category_rail!.max"
                  @change="setZoneSpan('category_rail', $event)"
                />
              </div>
              <div v-else class="fnote">Como tabs superiores ocupa una fila completa.</div>
            </template>

            <template v-else-if="zone.key === 'order_panel'">
              <div class="field">
                <label>Ancho · porciones (de 12)</label>
                <Stepper
                  :model-value="zone.span ?? SPAN_BOUNDS.order_panel!.min"
                  :min="SPAN_BOUNDS.order_panel!.min"
                  :max="SPAN_BOUNDS.order_panel!.max"
                  @change="setZoneSpan('order_panel', $event)"
                />
              </div>
            </template>

            <div v-else-if="zone.key === 'central_area'" class="fnote">
              Ancho automático: ocupa las porciones que dejan libres el rail y el panel de pedido.
            </div>
            <div v-else-if="zone.key === 'top_bar'" class="fnote">
              Ocupa el ancho completo; alto automático según su contenido.
            </div>
            <div v-else-if="zone.key === 'actions_footer'" class="fnote">
              Ocupa el ancho bajo el rail y el área central. Configura sus botones en el
              slot «Rejilla de acciones».
            </div>
          </div>

          <!-- component props -->
          <div v-if="zone.key === 'top_bar' && statusP" class="fgrp">
            <div class="gl">Contenido</div>
            <ToggleRow
              label="Mostrar turno"
              hint="Chip de turno + hora de apertura"
              :model-value="statusP.showShift"
              @change="setZoneProps('top_bar', { showShift: $event })"
            />
            <ToggleRow
              label="Mostrar camarera"
              hint="Nombre del camarero activo"
              :model-value="statusP.showWaiter"
              @change="setZoneProps('top_bar', { showWaiter: $event })"
            />
            <ToggleRow
              label="Reloj"
              hint="Hora actual"
              :model-value="statusP.showClock"
              @change="setZoneProps('top_bar', { showClock: $event })"
            />
          </div>

          <div v-else-if="zone.key === 'category_rail' && railP" class="fgrp">
            <div class="gl">Rail de categorías</div>
            <ToggleRow
              label="Contadores"
              hint="Nº de productos por familia"
              :model-value="railP.showCounts"
              @change="setZoneProps('category_rail', { showCounts: $event })"
            />
          </div>

          <div v-else-if="zone.key === 'central_area' && gridP" class="fgrp">
            <div class="gl">Grid de productos</div>
            <div class="field">
              <label>Columnas</label>
              <Stepper
                :model-value="gridP.columns"
                :min="2"
                :max="5"
                @change="setZoneProps('central_area', { columns: $event })"
              />
            </div>
            <div class="field">
              <label>Tamaño de tile</label>
              <SegControl
                :options="TILE_OPTIONS"
                :model-value="gridP.tileSize"
                @change="setZoneProps('central_area', { tileSize: $event })"
              />
            </div>
            <div class="field">
              <label>Familia mostrada</label>
              <select class="select" :value="gridP.family" @change="onFamilyChange">
                <option v-for="o in FAMILY_OPTIONS" :key="o.value" :value="o.value">
                  {{ o.label }}
                </option>
              </select>
            </div>
            <ToggleRow
              label="Precio en el tile"
              :model-value="gridP.showPrice"
              @change="setZoneProps('central_area', { showPrice: $event })"
            />
            <ToggleRow
              label="Etiqueta de IVA"
              :model-value="gridP.showTax"
              @change="setZoneProps('central_area', { showTax: $event })"
            />
          </div>

          <div v-else-if="zone.key === 'order_panel' && ticketP" class="fgrp">
            <div class="gl">Panel de ticket</div>
            <ToggleRow
              label="Totales"
              hint="Bloque de total a pagar"
              :model-value="ticketP.showTotals"
              @change="setZoneProps('order_panel', { showTotals: $event })"
            />
            <ToggleRow
              label="Desglose de IVA"
              hint="Base + IVA por tipo"
              :model-value="ticketP.showTaxBreakdown"
              @change="setZoneProps('order_panel', { showTaxBreakdown: $event })"
            />
            <ToggleRow
              label="Botón Cobrar grande"
              hint="CTA de acento a lo ancho"
              :model-value="ticketP.bigCobrar"
              @change="setZoneProps('order_panel', { bigCobrar: $event })"
            />
          </div>
        </template>
      </div>

      <div class="insp-foot">
        <button class="btn ghost" @click="clearSelection">Cerrar</button>
      </div>
    </template>
  </aside>
</template>

<style scoped>
.inspector {
  border-left: 1px solid var(--line);
  background: var(--panel);
  overflow-y: auto;
  display: flex;
  flex-direction: column;
}
.insp-empty {
  flex: 1;
  display: grid;
  place-content: center;
  text-align: center;
  gap: 12px;
  padding: 34px;
  color: var(--faint);
}
.insp-empty .big {
  font-size: 30px;
  opacity: 0.5;
}
.insp-empty p {
  margin: 0;
  font-size: 13px;
  line-height: 1.55;
  max-width: 210px;
}
.insp-head {
  padding: 15px 18px 13px;
  border-bottom: 1px solid var(--line);
  display: flex;
  align-items: center;
  gap: 11px;
}
.insp-glyph {
  width: 34px;
  height: 34px;
  border-radius: 9px;
  background: var(--accent-soft);
  color: var(--accent);
  display: grid;
  place-items: center;
  flex: none;
  font-size: 17px;
}
.insp-head .t {
  font-size: 15px;
  font-weight: 800;
}
.insp-head .s {
  font-size: 12px;
  color: var(--muted);
  margin-top: 1px;
}
.insp-body {
  padding: 16px 18px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.insp-comp {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 10px 12px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--panel-2);
  font-size: 13px;
}
.insp-comp .ci {
  font-size: 16px;
}
.insp-comp b {
  font-weight: 700;
}
.insp-comp .fixed {
  /* Tailwind (Nuxt UI) ships a global `.fixed { position: fixed }` utility that
     this badge's class name collides with; pin it back into the flex row. */
  position: static;
  margin-left: auto;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  color: var(--faint);
  border: 1px solid var(--line-strong);
  border-radius: 6px;
  padding: 2px 7px;
}
.fnote {
  font-size: 12px;
  color: var(--muted);
  line-height: 1.5;
  background: var(--panel-2);
  border: 1px solid var(--line);
  border-radius: 9px;
  padding: 10px 12px;
}
.fgrp {
  display: flex;
  flex-direction: column;
  gap: 9px;
}
.fgrp > .gl {
  font-size: 11px;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--faint);
  font-weight: 700;
}
.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.field label {
  font-size: 12.5px;
  font-weight: 650;
  color: var(--muted);
}
.select {
  border: 1px solid var(--line-strong);
  background: var(--panel-2);
  border-radius: 8px;
  padding: 9px 11px;
  outline: none;
  width: 100%;
  cursor: pointer;
  font: inherit;
  color: inherit;
}
.select:focus {
  border-color: var(--accent);
  box-shadow: 0 0 0 3px var(--accent-soft);
}
.chklist {
  display: flex;
  flex-direction: column;
  gap: 2px;
  max-height: 250px;
  overflow-y: auto;
  border: 1px solid var(--line-strong);
  border-radius: 9px;
  padding: 5px;
  background: var(--panel-2);
}
.chk {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 9px;
  border: none;
  background: transparent;
  border-radius: 7px;
  cursor: pointer;
  text-align: left;
  font-size: 13px;
  color: var(--muted);
  width: 100%;
  font-family: inherit;
}
.chk:hover {
  background: color-mix(in srgb, var(--ink) 5%, transparent);
  color: var(--ink);
}
.chk.on {
  color: var(--ink);
  font-weight: 650;
}
.chk .cbox {
  width: 19px;
  height: 19px;
  border-radius: 6px;
  border: 1.5px solid var(--line-strong);
  display: grid;
  place-items: center;
  font-size: 12px;
  color: var(--accent-ink);
  flex: none;
}
.chk.on .cbox {
  background: var(--accent);
  border-color: var(--accent);
}
.insp-foot {
  margin-top: auto;
  padding: 14px 18px;
  border-top: 1px solid var(--line);
  display: flex;
  gap: 8px;
}
.insp-foot .btn {
  flex: 1;
  font: inherit;
  font-size: 14px;
  font-weight: 700;
  border-radius: 9px;
  padding: 10px 14px;
  cursor: pointer;
  border: 1px solid var(--line);
  color: var(--muted);
  background: var(--panel-2);
}
.insp-foot .btn:hover {
  color: var(--ink);
  border-color: var(--line-strong);
}
</style>
