<script setup lang="ts">
// The floor designer — a Figma-style Sala editor (ticket 05 + editor pass): tool
// modes (select / hand), zoom, marquee multi-select, rigid group move, and
// align/distribute. A thin view over `useFloorDesigner`: it turns pointer /
// keyboard gestures into view-model calls and binds reactive state; all layout
// rules live in the geometry value-objects and the view-model. The geometry it
// writes is the same `pos_tables` the frontoffice Sala reads.
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { useFloorDesigner } from "./view-models/useFloorDesigner";
import DefaultItemsEditor from "./DefaultItemsEditor.vue";
import ScreenPanel from "../../../shell/ScreenPanel.vue";
import type { Table, TableShape } from "../domain/model/floor";
import type { AlignKind, DistributeAxis, Rect } from "../domain/model/geometry";

const vm = useFloorDesigner();
const {
  activeZoneId,
  activeZone,
  editBounds,
  zoneTabs,
  zoneTables,
  tool,
  zoom,
  selected,
  selectionCount,
  hasMultiSelection,
  dirty,
  error,
  printerOptions,
  tariffOptions,
  zoneTariffOptions,
  productOptions,
  backgroundImage,
  commonSeats,
  commonShape,
  commonPrinter,
  commonTariff,
  commonMergeable,
  load,
  selectZone,
  setBackground,
  setZoneTariff,
  addZoneDefaultItem,
  setZoneDefaultItemPerGuest,
  removeZoneDefaultItem,
  addTableDefaultItem,
  setTableDefaultItemPerGuest,
  removeTableDefaultItem,
  setViewport,
  setTool,
  setZoom,
  zoomIn,
  zoomOut,
  zoomToFit,
  isSelected,
  selectOne,
  toggle,
  selectInRect,
  clearSelection,
  selectionSnapshot,
  moveSelectionBy,
  commitSelection,
  nudgeSelection,
  resizeTo,
  rotateTo,
  commit,
  alignSelection,
  distributeSelection,
  setCode,
  setSeats,
  setShape,
  setPrinter,
  setTariff,
  toggleMergeable,
  setSeatsAll,
  setShapeAll,
  setPrinterAll,
  setTariffAll,
  setMergeableAll,
  addTable,
  duplicateSelection,
  removeSelection,
  publish,
  selectByCode,
} = vm;

const SHAPES: { key: TableShape; label: string }[] = [
  { key: "square", label: "Cuadrada" },
  { key: "rect", label: "Rectangular" },
  { key: "circle", label: "Redonda" },
];
function shapeLabel(shape: TableShape): string {
  return SHAPES.find((s) => s.key === shape)?.label ?? "";
}

const ALIGNMENTS: { key: AlignKind; label: string }[] = [
  { key: "left", label: "Alinear a la izquierda" },
  { key: "hcenter", label: "Centrar horizontalmente" },
  { key: "right", label: "Alinear a la derecha" },
  { key: "top", label: "Alinear arriba" },
  { key: "vcenter", label: "Centrar verticalmente" },
  { key: "bottom", label: "Alinear abajo" },
];

const wrapEl = ref<HTMLElement | null>(null);
const floorEl = ref<HTMLElement | null>(null);
const stageEl = ref<HTMLElement | null>(null);
const bgInput = ref<HTMLInputElement | null>(null);
const dragging = ref(false);
const panning = ref(false);
const marquee = ref<Rect | null>(null);

const zoomPct = computed(() => Math.round(zoom.value * 100));
const canDistribute = computed(() => selectionCount.value >= 3);

// The floor reserves the scaled scroll space (and fills the container when the
// room is smaller); the stage holds tables at natural coords, scaled by `zoom`.
const floorStyle = computed(() => ({
  width: editBounds.value.w * zoom.value + "px",
  height: editBounds.value.h * zoom.value + "px",
  backgroundSize: `${40 * zoom.value}px ${40 * zoom.value}px`,
}));
const stageStyle = computed(() => ({
  width: editBounds.value.w + "px",
  height: editBounds.value.h + "px",
  transform: `scale(${zoom.value})`,
}));
const marqueeStyle = computed(() =>
  marquee.value
    ? {
      left: marquee.value.x + "px",
      top: marquee.value.y + "px",
      width: marquee.value.w + "px",
      height: marquee.value.h + "px",
    }
    : {},
);

// ----- pointer plumbing -----
function endGesture(move: (e: PointerEvent) => void, done: () => void): void {
  function up(): void {
    document.removeEventListener("pointermove", move);
    document.removeEventListener("pointerup", up);
    done();
  }
  document.addEventListener("pointermove", move);
  document.addEventListener("pointerup", up);
}
/** Client point → natural stage (table) coordinates, undoing zoom + scroll. */
function toStage(e: PointerEvent): { x: number; y: number } {
  const r = stageEl.value?.getBoundingClientRect();
  if (!r) return { x: 0, y: 0 };
  return { x: (e.clientX - r.left) / zoom.value, y: (e.clientY - r.top) / zoom.value };
}

// ----- table gestures -----
function onTablePointerDown(e: PointerEvent, t: Table): void {
  if (tool.value === "hand") {
    startPan(e);
    return;
  }
  e.preventDefault();
  e.stopPropagation();
  if (e.shiftKey) {
    toggle(t.id);
    return;
  }
  if (!isSelected(t.id)) selectOne(t.id);
  startMove(e);
}

function startMove(e: PointerEvent): void {
  const snapshot = selectionSnapshot();
  const start = toStage(e);
  let moved = false;
  dragging.value = true;
  endGesture(
    (ev) => {
      const p = toStage(ev);
      const dx = p.x - start.x;
      const dy = p.y - start.y;
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) moved = true;
      moveSelectionBy(snapshot, dx, dy);
    },
    () => {
      dragging.value = false;
      if (moved) commitSelection();
    },
  );
}

function startResize(e: PointerEvent, t: Table): void {
  e.preventDefault();
  e.stopPropagation();
  endGesture(
    (ev) => {
      const p = toStage(ev);
      resizeTo(t.id, p.x - t.x, p.y - t.y);
    },
    () => commit(t.id),
  );
}

function startRotate(e: PointerEvent, t: Table): void {
  e.preventDefault();
  e.stopPropagation();
  const r = stageEl.value?.getBoundingClientRect();
  if (!r) return;
  const cx = r.left + (t.x + t.w / 2) * zoom.value;
  const cy = r.top + (t.y + t.h / 2) * zoom.value;
  endGesture(
    (ev) => {
      const deg =
        (Math.atan2(ev.clientY - cy, ev.clientX - cx) * 180) / Math.PI + 90;
      rotateTo(t.id, deg);
    },
    () => commit(t.id),
  );
}

// ----- empty-floor gestures: pan (hand) or marquee (select) -----
function onFloorPointerDown(e: PointerEvent): void {
  if (e.target !== floorEl.value && e.target !== stageEl.value) return;
  if (tool.value === "hand") startPan(e);
  else startMarquee(e);
}

function startPan(e: PointerEvent): void {
  const wrap = wrapEl.value;
  if (!wrap) return;
  e.preventDefault();
  const startX = e.clientX;
  const startY = e.clientY;
  const startLeft = wrap.scrollLeft;
  const startTop = wrap.scrollTop;
  endGesture(
    (ev) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) panning.value = true;
      wrap.scrollLeft = startLeft - dx;
      wrap.scrollTop = startTop - dy;
    },
    () => {
      panning.value = false;
    },
  );
}

function startMarquee(e: PointerEvent): void {
  e.preventDefault();
  const start = toStage(e);
  const additive = e.shiftKey;
  let moved = false;
  marquee.value = { x: start.x, y: start.y, w: 0, h: 0 };
  endGesture(
    (ev) => {
      const p = toStage(ev);
      if (Math.abs(p.x - start.x) > 2 || Math.abs(p.y - start.y) > 2) moved = true;
      marquee.value = {
        x: Math.min(start.x, p.x),
        y: Math.min(start.y, p.y),
        w: Math.abs(p.x - start.x),
        h: Math.abs(p.y - start.y),
      };
    },
    () => {
      if (moved && marquee.value) selectInRect(marquee.value, additive);
      else clearSelection();
      marquee.value = null;
    },
  );
}

// ----- zoom -----
function onWheel(e: WheelEvent): void {
  if (!e.ctrlKey && !e.metaKey) return; // plain wheel scrolls; ctrl/⌘ zooms
  e.preventDefault();
  setZoom(zoom.value * (e.deltaY < 0 ? 1.1 : 1 / 1.1));
}
function onFit(): void {
  const wrap = wrapEl.value;
  if (wrap) zoomToFit(wrap.clientWidth, wrap.clientHeight);
}

// ----- toolbar / inspector actions -----
async function onAdd(shape: TableShape): Promise<void> {
  const t = await addTable(shape);
  if (t) showToast(`Mesa ${t.code} añadida`, "＋");
}
async function onDuplicate(): Promise<void> {
  const n = await duplicateSelection();
  if (n > 0) showToast(n === 1 ? "Mesa duplicada" : `${n} mesas duplicadas`, "⧉");
}
async function onDelete(): Promise<void> {
  const n = await removeSelection();
  if (n > 0) showToast(n === 1 ? "Mesa eliminada" : `${n} mesas eliminadas`, "🗑");
  else if (error.value) showToast(error.value, "⚠");
}
function onPublish(): void {
  publish();
  showToast("Distribución publicada · 2 terminales actualizados", "✓");
}

// ----- background image -----
function onBgFile(e: Event): void {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = ""; // allow re-picking the same file later
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    void setBackground(String(reader.result));
    showToast("Fondo de sala actualizado", "🖼️");
  };
  reader.readAsDataURL(file);
}
function removeBackground(): void {
  void setBackground(null);
  showToast("Fondo de sala quitado", "🗑");
}

// single-table
function onSeatsInput(value: string): void {
  if (selected.value) setSeats(selected.value.id, Number.parseInt(value, 10));
}
function seatDelta(delta: number): void {
  if (selected.value) setSeats(selected.value.id, selected.value.seats + delta);
}
// bulk
function onBulkSeatsInput(value: string): void {
  setSeatsAll(Number.parseInt(value, 10));
}
function bulkSeatDelta(delta: number): void {
  setSeatsAll((commonSeats.value ?? 2) + delta);
}
function onBulkMergeable(): void {
  setMergeableAll(!(commonMergeable.value ?? false));
}

// ----- keyboard -----
function onKeydown(e: KeyboardEvent): void {
  const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
  if (tag === "input" || tag === "select" || tag === "textarea") return;
  if (e.key === "v" || e.key === "V") return setTool("select");
  if (e.key === "h" || e.key === "H") return setTool("hand");
  if (e.key === "Escape") return clearSelection();
  if (e.key === "+" || e.key === "=") {
    e.preventDefault();
    return zoomIn();
  }
  if (e.key === "-" || e.key === "_") {
    e.preventDefault();
    return zoomOut();
  }
  if (selectionCount.value === 0) return;
  if (e.key === "Delete" || e.key === "Backspace") {
    e.preventDefault();
    void onDelete();
  } else if (e.key === "ArrowLeft") {
    e.preventDefault();
    nudgeSelection(-1, 0);
  } else if (e.key === "ArrowRight") {
    e.preventDefault();
    nudgeSelection(1, 0);
  } else if (e.key === "ArrowUp") {
    e.preventDefault();
    nudgeSelection(0, -1);
  } else if (e.key === "ArrowDown") {
    e.preventDefault();
    nudgeSelection(0, 1);
  }
}

// "Find a mesa by code" — a screen-local search box in the navbar. The shared
// shell topbar search (lib/search.ts) was retired with the shell swap (#5), so
// the term lives here now and resets when the screen unmounts.
const mesaSearch = ref("");
watch(mesaSearch, (q) => selectByCode(q));

// Feed the container size to the view-model so the editable floor fills 100% of
// the visible canvas (and tracks resizes).
let resizeObs: ResizeObserver | undefined;
function measureViewport(): void {
  const el = wrapEl.value;
  if (el) setViewport(el.clientWidth, el.clientHeight);
}
onMounted(() => {
  void load();
  window.addEventListener("keydown", onKeydown);
  measureViewport();
  if (wrapEl.value) {
    resizeObs = new ResizeObserver(measureViewport);
    resizeObs.observe(wrapEl.value);
  }
});
onUnmounted(() => {
  window.removeEventListener("keydown", onKeydown);
  resizeObs?.disconnect();
});

// ----- toast -----
const toast = ref<{ msg: string; icon: string } | null>(null);
let toastTimer: number | undefined;
function showToast(msg: string, icon: string): void {
  toast.value = { msg, icon };
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => (toast.value = null), 2400);
}

function alignBtn(kind: AlignKind): void {
  alignSelection(kind);
}
function distributeBtn(axis: DistributeAxis): void {
  distributeSelection(axis);
}
</script>

<template>
  <ScreenPanel :ui="{ body: 'p-0 gap-0 overflow-hidden' }">
    <!-- Navbar title — the zone selector. It used to teleport into the shared
         `#topbar-extra`, retired with the shell swap (#5); it's now this
         screen's own navbar title control. -->
    <template #title>
      <span class="pnl-name">Sala</span>
      <label class="zone-select">
        <span class="zs-ic" aria-hidden="true">🗺️</span>
        <select
aria-label="Zona" :value="activeZoneId"
          @change="selectZone(($event.target as HTMLSelectElement).value)">
          <option v-for="z in zoneTabs" :key="z.id" :value="z.id">
            {{ z.name }} ({{ z.count }})
          </option>
        </select>
      </label>
    </template>

    <!-- Navbar right — find-a-mesa search (screen-local, #5) + the primary
         "publish to terminals" action. -->
    <template #actions>
      <UInput
        v-model="mesaSearch"
        icon="i-lucide-search"
        placeholder="Buscar mesa"
        size="sm"
        class="mesa-search"
      />
      <UButton icon="i-lucide-monitor" color="primary" @click="onPublish">
        {{ dirty ? "Publicar cambios" : "Publicar en terminales" }}
      </UButton>
    </template>

    <!-- Editing tools (Añadir / Fondo / align+distribute) — the sub-toolbar. -->
    <template #toolbar>
      <div class="tools">
      <div class="add-menu">
        <span class="lbl">Añadir</span>
        <button
v-for="sh in SHAPES" :key="sh.key" class="shape-btn" :title="`Mesa ${sh.label.toLowerCase()}`"
          @click="onAdd(sh.key)">
          <svg v-if="sh.key === 'square'" width="16" height="16" viewBox="0 0 16 16">
            <rect x="3" y="3" width="10" height="10" rx="2" fill="none" stroke="currentColor" stroke-width="1.6" />
          </svg>
          <svg v-else-if="sh.key === 'rect'" width="20" height="16" viewBox="0 0 20 16">
            <rect x="2.5" y="4" width="15" height="8" rx="2" fill="none" stroke="currentColor" stroke-width="1.6" />
          </svg>
          <svg v-else width="16" height="16" viewBox="0 0 16 16">
            <circle cx="8" cy="8" r="5.6" fill="none" stroke="currentColor" stroke-width="1.6" />
          </svg>
        </button>
      </div>

      <!-- background image for the zone -->
      <div class="bg-menu">
        <input ref="bgInput" type="file" accept="image/*" class="hidden-file" @change="onBgFile" />
        <button class="chip-btn" title="Imagen de fondo de la sala" @click="bgInput?.click()">
          <svg
width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"
            stroke-linecap="round" stroke-linejoin="round">
            <rect x="3" y="3" width="18" height="18" rx="2" />
            <circle cx="8.5" cy="8.5" r="1.5" />
            <path d="M21 15l-5-5L5 21" />
          </svg>
          {{ backgroundImage ? "Cambiar fondo" : "Fondo" }}
        </button>
        <button v-if="backgroundImage" class="chip-btn danger" title="Quitar fondo" @click="removeBackground">
          Quitar
        </button>
      </div>

      <!-- alignment controls — only with a multi-selection -->
      <div v-if="hasMultiSelection" class="align-group">
        <span class="lbl">Alinear</span>
        <button v-for="a in ALIGNMENTS" :key="a.key" class="align-btn" :title="a.label" @click="alignBtn(a.key)">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5">
            <template v-if="a.key === 'left'">
              <line x1="2" y1="2" x2="2" y2="14" />
              <rect x="3.5" y="4" width="8" height="2.6" fill="currentColor" stroke="none" />
              <rect x="3.5" y="9.4" width="5" height="2.6" fill="currentColor" stroke="none" />
            </template>
            <template v-else-if="a.key === 'right'">
              <line x1="14" y1="2" x2="14" y2="14" />
              <rect x="4.5" y="4" width="8" height="2.6" fill="currentColor" stroke="none" />
              <rect x="7.5" y="9.4" width="5" height="2.6" fill="currentColor" stroke="none" />
            </template>
            <template v-else-if="a.key === 'hcenter'">
              <line x1="8" y1="2" x2="8" y2="14" />
              <rect x="4" y="4" width="8" height="2.6" fill="currentColor" stroke="none" />
              <rect x="5.5" y="9.4" width="5" height="2.6" fill="currentColor" stroke="none" />
            </template>
            <template v-else-if="a.key === 'top'">
              <line x1="2" y1="2" x2="14" y2="2" />
              <rect x="4" y="3.5" width="2.6" height="8" fill="currentColor" stroke="none" />
              <rect x="9.4" y="3.5" width="2.6" height="5" fill="currentColor" stroke="none" />
            </template>
            <template v-else-if="a.key === 'bottom'">
              <line x1="2" y1="14" x2="14" y2="14" />
              <rect x="4" y="4.5" width="2.6" height="8" fill="currentColor" stroke="none" />
              <rect x="9.4" y="7.5" width="2.6" height="5" fill="currentColor" stroke="none" />
            </template>
            <template v-else>
              <line x1="2" y1="8" x2="14" y2="8" />
              <rect x="4" y="4" width="2.6" height="8" fill="currentColor" stroke="none" />
              <rect x="9.4" y="5.5" width="2.6" height="5" fill="currentColor" stroke="none" />
            </template>
          </svg>
        </button>
        <span class="ag-div" />
        <button
class="align-btn" :disabled="!canDistribute" title="Distribuir horizontalmente"
          @click="distributeBtn('h')">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
            <rect x="1.5" y="4" width="2.4" height="8" />
            <rect x="6.8" y="4" width="2.4" height="8" />
            <rect x="12.1" y="4" width="2.4" height="8" />
          </svg>
        </button>
        <button
class="align-btn" :disabled="!canDistribute" title="Distribuir verticalmente"
          @click="distributeBtn('v')">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
            <rect x="4" y="1.5" width="8" height="2.4" />
            <rect x="4" y="6.8" width="8" height="2.4" />
            <rect x="4" y="12.1" width="8" height="2.4" />
          </svg>
        </button>
      </div>
      </div>
    </template>

    <section class="designer">
    <div class="work">
      <!-- canvas -->
      <div ref="wrapEl" class="canvas-wrap" :class="{ 'tool-hand': tool === 'hand', panning }" @wheel="onWheel">
        <div ref="floorEl" class="floor" :style="floorStyle" @pointerdown="onFloorPointerDown">
          <div ref="stageEl" class="stage" :style="stageStyle">
            <img v-if="backgroundImage" class="floor-bg" :src="backgroundImage" alt="" draggable="false" />
            <div
v-for="t in zoneTables" :key="t.id" class="tbl" :class="{
              round: t.shape === 'circle',
              small: t.w <= 68,
              sel: isSelected(t.id),
            }" :style="{
              left: t.x + 'px',
              top: t.y + 'px',
              width: t.w + 'px',
              height: t.h + 'px',
              transform: `rotate(${t.rotation}deg)`,
            }" @pointerdown="onTablePointerDown($event, t)">
              <span class="code">{{ t.code }}</span>
              <span class="pax">{{ t.seats }} pax</span>
              <span v-if="t.mergeable" class="mrg">unir</span>

              <!-- resize/rotate handles only on a single selection -->
              <template v-if="selected && selected.id === t.id">
                <div class="handle h-resize" @pointerdown="startResize($event, t)" />
                <template v-if="t.shape !== 'circle'">
                  <div class="h-rot-stem" />
                  <div class="handle h-rotate" @pointerdown="startRotate($event, t)">
                    <svg
viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"
                      stroke-linecap="round">
                      <path d="M20 11a8 8 0 1 0-2.3 6" />
                      <path d="M20 4v6h-6" />
                    </svg>
                  </div>
                </template>
              </template>
            </div>

            <div v-if="marquee" class="marquee" :style="marqueeStyle" />
          </div>
        </div>

        <!-- mode bar (tools + zoom) -->
        <div class="mode-bar">
          <button class="mode" :class="{ on: tool === 'select' }" title="Seleccionar (V)" @click="setTool('select')">
            <svg width="16" height="16" viewBox="0 0 20 20" fill="currentColor">
              <path d="M4 3l12 6-5 1.4L8.4 16 4 3z" />
            </svg>
          </button>
          <button
class="mode" :class="{ on: tool === 'hand' }" title="Mano · mover lienzo (H)"
            @click="setTool('hand')">
            <svg
width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"
              stroke-linecap="round" stroke-linejoin="round">
              <path
                d="M8 11V5.5a1.5 1.5 0 0 1 3 0V10m0-.5V4.5a1.5 1.5 0 0 1 3 0V10m0-.5a1.5 1.5 0 0 1 3 0V13a6 6 0 0 1-6 6h-1a6 6 0 0 1-5.2-3L5 13.5a1.5 1.5 0 0 1 2.6-1.5L8 12.5" />
            </svg>
          </button>
          <div class="mode-div" />
          <button class="mode zbtn" title="Alejar" @click="zoomOut">−</button>
          <button class="zlabel" title="Ajustar a la vista" @click="onFit">{{ zoomPct }}%</button>
          <button class="mode zbtn" title="Acercar" @click="zoomIn">+</button>
        </div>
      </div>

      <!-- inspector -->
      <aside class="inspector">
        <!-- 0 selected: the active zone's own settings (tariff + cubiertos) -->
        <template v-if="selectionCount === 0 && activeZone">
          <div class="insp-head">
            <div class="insp-glyph">
              <svg
width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                <path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15M15 6v15" />
              </svg>
            </div>
            <div>
              <div class="t">{{ activeZone.name }}</div>
              <div class="s">Ajustes de la zona</div>
            </div>
          </div>

          <div class="insp-body">
            <div class="field">
              <label for="z-tariff">Tarifa de la zona</label>
              <select
id="z-tariff" class="select" :value="activeZone.tariff_id ?? ''"
                @change="setZoneTariff(($event.target as HTMLSelectElement).value || null)">
                <option v-for="t in zoneTariffOptions" :key="t.id ?? 'base'" :value="t.id ?? ''">
                  {{ t.name }}
                </option>
              </select>
            </div>

            <div class="field">
              <label>Línea por defecto (cubiertos)</label>
              <DefaultItemsEditor
:items="activeZone.default_items" :options="productOptions"
                @add="addZoneDefaultItem" @toggle-guest="setZoneDefaultItemPerGuest"
                @remove="removeZoneDefaultItem" />
              <p class="field-hint">Se añade a cada ticket abierto en esta zona.</p>
            </div>
          </div>

          <div class="insp-foot-hint">
            Toca una mesa para editarla, o arrastra en el suelo para seleccionar varias.
          </div>
        </template>

        <!-- single table -->
        <template v-else-if="selected">
          <div class="insp-head">
            <div class="insp-glyph">
              <svg v-if="selected.shape === 'circle'" width="18" height="18" viewBox="0 0 18 18">
                <circle cx="9" cy="9" r="6.4" fill="none" stroke="currentColor" stroke-width="1.8" />
              </svg>
              <svg v-else-if="selected.shape === 'rect'" width="18" height="18" viewBox="0 0 18 18">
                <rect
x="1.5" y="4.5" width="15" height="9" rx="2" fill="none" stroke="currentColor"
                  stroke-width="1.8" />
              </svg>
              <svg v-else width="18" height="18" viewBox="0 0 18 18">
                <rect x="3" y="3" width="12" height="12" rx="2" fill="none" stroke="currentColor" stroke-width="1.8" />
              </svg>
            </div>
            <div>
              <div class="t">Mesa {{ selected.code }}</div>
              <div class="s">{{ shapeLabel(selected.shape) }} · {{ selected.seats }} comensales</div>
            </div>
          </div>

          <div class="insp-body">
            <div class="grid2">
              <div class="field">
                <label for="i-code">Código</label>
                <input
id="i-code" class="input" :value="selected.code" maxlength="6"
                  @input="setCode(selected.id, ($event.target as HTMLInputElement).value)" />
              </div>
              <div class="field">
                <label for="i-seats">Comensales</label>
                <div class="stepper">
                  <button aria-label="Menos" @click="seatDelta(-1)">−</button>
                  <input
id="i-seats" class="num" inputmode="numeric" :value="selected.seats"
                    @input="onSeatsInput(($event.target as HTMLInputElement).value)" />
                  <button aria-label="Más" @click="seatDelta(1)">+</button>
                </div>
              </div>
            </div>

            <div class="field">
              <label>Forma</label>
              <div class="seg">
                <button
v-for="sh in SHAPES" :key="sh.key" :aria-pressed="selected.shape === sh.key"
                  @click="setShape(selected.id, sh.key)">
                  <svg v-if="sh.key === 'square'" width="18" height="18" viewBox="0 0 18 18">
                    <rect
x="3" y="3" width="12" height="12" rx="2" fill="none" stroke="currentColor"
                      stroke-width="1.8" />
                  </svg>
                  <svg v-else-if="sh.key === 'rect'" width="18" height="18" viewBox="0 0 18 18">
                    <rect
x="1.5" y="4.5" width="15" height="9" rx="2" fill="none" stroke="currentColor"
                      stroke-width="1.8" />
                  </svg>
                  <svg v-else width="18" height="18" viewBox="0 0 18 18">
                    <circle cx="9" cy="9" r="6.4" fill="none" stroke="currentColor" stroke-width="1.8" />
                  </svg>
                  <!-- <span>{{ sh.label }}</span> -->
                </button>
              </div>
            </div>

            <div class="field">
              <label for="i-printer">Impresora por defecto</label>
              <select
id="i-printer" class="select" :value="selected.default_printer_id ?? ''"
                @change="setPrinter(selected.id, ($event.target as HTMLSelectElement).value || null)">
                <option v-for="p in printerOptions" :key="p.id ?? 'auto'" :value="p.id ?? ''">
                  {{ p.name }}
                </option>
              </select>
            </div>

            <div class="field">
              <label for="i-tariff">Tarifa de precios</label>
              <select
id="i-tariff" class="select" :value="selected.tariff_id ?? ''"
                @change="setTariff(selected.id, ($event.target as HTMLSelectElement).value || null)">
                <option v-for="t in tariffOptions" :key="t.id ?? 'inherit'" :value="t.id ?? ''">
                  {{ t.name }}
                </option>
              </select>
            </div>

            <div class="field">
              <label>Línea por defecto (cubiertos)</label>
              <DefaultItemsEditor
:items="selected.default_items" :options="productOptions"
                @add="(pid: string) => addTableDefaultItem(selected!.id, pid)"
                @toggle-guest="(i: number, v: boolean) => setTableDefaultItemPerGuest(selected!.id, i, v)"
                @remove="(i: number) => removeTableDefaultItem(selected!.id, i)" />
              <p class="field-hint">
                {{ selected.default_items.length
                  ? "Sustituye a la línea de la zona en esta mesa."
                  : "Vacío: la mesa hereda la línea de la zona." }}
              </p>
            </div>

            <div class="field">
              <div class="row-toggle">
                <div>
                  <div class="rt-label">Mesa combinable</div>
                  <div class="rt-hint">Se puede unir con vecinas para grupos</div>
                </div>
                <button
class="switch" role="switch" :aria-checked="selected.mergeable"
                  @click="toggleMergeable(selected.id)" />
              </div>
            </div>

            <div class="field">
              <label>Geometría</label>
              <div class="geo">
                <div class="g"><span>Posición</span><b class="num">{{ selected.x }}, {{ selected.y }}</b></div>
                <div class="g"><span>Tamaño</span><b class="num">{{ selected.w }}×{{ selected.h }}</b></div>
                <div class="g"><span>Rotación</span><b class="num">{{ selected.rotation }}°</b></div>
              </div>
            </div>
          </div>

          <div class="insp-foot">
            <button class="btn btn-ghost sm" @click="onDuplicate">Duplicar</button>
            <button class="btn btn-danger sm" @click="onDelete">Eliminar</button>
          </div>
        </template>

        <!-- multi selection: shared settings only (no código, no geometría) -->
        <template v-else>
          <div class="insp-head">
            <div class="insp-glyph multi">
              <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.6">
                <rect x="2" y="2" width="9" height="9" rx="1.5" />
                <rect x="7" y="7" width="9" height="9" rx="1.5" />
              </svg>
            </div>
            <div>
              <div class="t">{{ selectionCount }} mesas seleccionadas</div>
              <div class="s">Se aplica a todas · alinea con la barra superior</div>
            </div>
          </div>

          <div class="insp-body">
            <div class="field">
              <label>Comensales</label>
              <div class="stepper">
                <button aria-label="Menos" @click="bulkSeatDelta(-1)">−</button>
                <input
class="num" inputmode="numeric" :value="commonSeats ?? ''" placeholder="Varios"
                  @input="onBulkSeatsInput(($event.target as HTMLInputElement).value)" />
                <button aria-label="Más" @click="bulkSeatDelta(1)">+</button>
              </div>
            </div>

            <div class="field">
              <label>Forma</label>
              <div class="seg">
                <button
v-for="sh in SHAPES" :key="sh.key" :aria-pressed="commonShape === sh.key"
                  @click="setShapeAll(sh.key)">
                  <svg v-if="sh.key === 'square'" width="18" height="18" viewBox="0 0 18 18">
                    <rect
x="3" y="3" width="12" height="12" rx="2" fill="none" stroke="currentColor"
                      stroke-width="1.8" />
                  </svg>
                  <svg v-else-if="sh.key === 'rect'" width="18" height="18" viewBox="0 0 18 18">
                    <rect
x="1.5" y="4.5" width="15" height="9" rx="2" fill="none" stroke="currentColor"
                      stroke-width="1.8" />
                  </svg>
                  <svg v-else width="18" height="18" viewBox="0 0 18 18">
                    <circle cx="9" cy="9" r="6.4" fill="none" stroke="currentColor" stroke-width="1.8" />
                  </svg>
                  <!-- <span>{{ sh.label }}</span> -->
                </button>
              </div>
            </div>

            <div class="field">
              <label for="i-printer-bulk">Impresora por defecto</label>
              <select
id="i-printer-bulk" class="select" :value="commonPrinter ?? ''"
                @change="setPrinterAll(($event.target as HTMLSelectElement).value || null)">
                <option value="" disabled hidden>Varios</option>
                <option v-for="p in printerOptions" :key="p.id ?? 'auto'" :value="p.id ?? ''">
                  {{ p.name }}
                </option>
              </select>
            </div>

            <div class="field">
              <label for="i-tariff-bulk">Tarifa de precios</label>
              <select
id="i-tariff-bulk" class="select" :value="commonTariff ?? ''"
                @change="setTariffAll(($event.target as HTMLSelectElement).value || null)">
                <option value="" disabled hidden>Varias</option>
                <option v-for="t in tariffOptions" :key="t.id ?? 'inherit'" :value="t.id ?? ''">
                  {{ t.name }}
                </option>
              </select>
            </div>

            <div class="field">
              <div class="row-toggle">
                <div>
                  <div class="rt-label">Mesas combinables</div>
                  <div class="rt-hint">Se aplica a las {{ selectionCount }} seleccionadas</div>
                </div>
                <button
class="switch" :class="{ mixed: commonMergeable === null }" role="switch"
                  :aria-checked="commonMergeable === true" @click="onBulkMergeable" />
              </div>
            </div>
          </div>

          <div class="insp-foot">
            <button class="btn btn-ghost sm" @click="onDuplicate">Duplicar</button>
            <button class="btn btn-danger sm" @click="onDelete">Eliminar</button>
          </div>
        </template>
      </aside>
    </div>

    <div class="toast" :class="{ show: toast }">
      <template v-if="toast">
        <span>{{ toast.icon }}</span><span>{{ toast.msg }}</span>
      </template>
    </div>
    </section>
  </ScreenPanel>
</template>

<style scoped>
/* Ported from the floor-designer proto and extended into a Figma-style editor;
   tokens come from @repo/ui. */
/* The panel body is flush + full-height (ScreenPanel `:ui` override): this
   fills it, and the canvas-wrap scrolls internally rather than the panel. */
.designer {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}

/* Editing-tools row, laid into the ScreenPanel sub-toolbar (#5/#11). */
.tools {
  display: flex;
  align-items: center;
  gap: 14px;
  width: 100%;
  flex-wrap: wrap;
}

/* Navbar title: the "Sala" label before the zone selector control. */
.pnl-name {
  font-weight: 800;
  letter-spacing: -0.02em;
  margin-right: 2px;
}

/* Find-a-mesa search box in the navbar #actions slot. */
.mesa-search {
  width: 180px;
}

/* Zone combobox — teleported into the shared topbar (scoped styles follow it). */
.zone-select {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 34px;
  padding: 0 4px 0 10px;
  background: var(--panel-2);
  border: 1px solid var(--line);
  border-radius: 9px;
}

.zone-select:focus-within {
  border-color: var(--accent);
  box-shadow: 0 0 0 3px var(--accent-soft);
}

.zone-select .zs-ic {
  font-size: 13px;
  opacity: 0.8;
}

.zone-select select {
  border: none;
  background: transparent;
  outline: none;
  cursor: pointer;
  font-family: inherit;
  font-size: 14px;
  font-weight: 650;
  color: inherit;
  padding: 6px 4px;
}

.add-menu {
  display: flex;
  align-items: center;
  gap: 6px;
}

.add-menu .lbl {
  font-size: 11px;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--faint);
  font-weight: 700;
  margin-right: 2px;
}

.shape-btn {
  width: 38px;
  height: 38px;
  border-radius: 9px;
  border: 1px dashed var(--line-strong);
  background: var(--panel-2);
  cursor: pointer;
  display: grid;
  place-items: center;
  color: var(--muted);
}

.shape-btn:hover {
  border-color: var(--accent);
  color: var(--ink);
  background: var(--accent-soft);
}

.shape-btn svg {
  display: block;
}

/* ===== background-image controls ===== */
.hidden-file {
  display: none;
}

.bg-menu {
  display: flex;
  align-items: center;
  gap: 6px;
}

.chip-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 38px;
  padding: 0 12px;
  border: 1px solid var(--line);
  background: var(--panel-2);
  border-radius: 9px;
  cursor: pointer;
  font-family: inherit;
  font-size: 13px;
  font-weight: 650;
  color: var(--muted);
}

.chip-btn:hover {
  color: var(--ink);
  border-color: var(--line-strong);
}

.chip-btn svg {
  display: block;
}

.chip-btn.danger {
  color: var(--danger);
  border-color: color-mix(in srgb, var(--danger) 30%, var(--line));
  background: var(--danger-soft);
}

.btn {
  border: none;
  cursor: pointer;
  border-radius: 9px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 10px 15px;
  font-size: 14px;
  font-family: inherit;
  color: inherit;
}

.btn.sm {
  padding: 8px 12px;
  font-size: 13px;
}

.btn-primary {
  background: var(--accent);
  color: var(--accent-ink);
  box-shadow: 0 8px 18px -12px color-mix(in srgb, var(--accent) 80%, transparent);
}

.btn-primary:hover {
  filter: brightness(1.04);
}

.btn-ghost {
  background: var(--panel-2);
  color: var(--muted);
  border: 1px solid var(--line);
}

.btn-ghost:hover {
  color: var(--ink);
  border-color: var(--line-strong);
}

.btn-danger {
  background: var(--danger-soft);
  color: var(--danger);
  border: 1px solid color-mix(in srgb, var(--danger) 30%, var(--line));
}

.btn-danger:hover {
  border-color: var(--danger);
}

/* ===== work area: canvas + inspector ===== */
.work {
  flex: 1;
  min-height: 0;
  display: flex;
  position: relative;
}

.canvas-wrap {
  flex: 1;
  min-width: 0;
  overflow: auto;
  background: var(--panel);
}

.canvas-wrap.tool-hand {
  cursor: grab;
}

.canvas-wrap.panning {
  cursor: grabbing;
}

/* The room floor fills the container; when the room is bigger it scrolls. */
.floor {
  position: relative;
  box-sizing: border-box;
  min-width: 100%;
  min-height: 100%;
  background-color: var(--panel);
  background-image: linear-gradient(var(--line) 1px, transparent 1px),
    linear-gradient(90deg, var(--line) 1px, transparent 1px);
  background-position: -1px -1px;
}

.tool-hand .floor {
  cursor: inherit;
}

.stage {
  position: absolute;
  top: 0;
  left: 0;
  transform-origin: 0 0;
}

/* Zone backdrop — fills the editable floor, sits under the tables, and never
   intercepts pointer gestures (marquee / pan pass through to the stage). */
.floor-bg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  pointer-events: none;
  user-select: none;
  border-radius: 2px;
}

.marquee {
  position: absolute;
  border: 1.5px solid var(--accent);
  background: color-mix(in srgb, var(--accent) 12%, transparent);
  border-radius: 2px;
  pointer-events: none;
  z-index: 20;
}

.tbl {
  position: absolute;
  background: var(--panel-2);
  border: 1.6px solid var(--line-strong);
  border-radius: 12px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1px;
  padding: 6px;
  text-align: center;
  cursor: grab;
  user-select: none;
  box-shadow: var(--tap);
  transition: border-color 0.12s ease, box-shadow 0.12s ease;
}

.tool-hand .tbl {
  cursor: inherit;
}

.tbl:hover {
  border-color: var(--muted);
}

.tbl.round {
  border-radius: 50%;
}

.tbl .code {
  font-size: 15px;
  font-weight: 800;
  letter-spacing: -0.01em;
  line-height: 1;
}

.tbl .pax {
  font-size: 10.5px;
  color: var(--faint);
}

.tbl .mrg {
  position: absolute;
  top: 5px;
  right: 7px;
  font-size: 8.5px;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--faint);
}

.tbl.sel {
  border-color: var(--accent);
  border-style: solid;
  box-shadow: 0 0 0 3px var(--accent-soft), var(--tap);
  z-index: 5;
}

.tbl.small .pax {
  display: none;
}

.tbl.small .code {
  font-size: 13px;
}

.handle {
  position: absolute;
  z-index: 6;
}

.h-resize {
  width: 15px;
  height: 15px;
  right: -8px;
  bottom: -8px;
  background: var(--panel);
  border: 1.6px solid var(--accent);
  border-radius: 4px;
  cursor: nwse-resize;
  box-shadow: var(--tap);
}

.h-rot-stem {
  position: absolute;
  left: 50%;
  top: -26px;
  width: 1.6px;
  height: 26px;
  background: var(--accent);
  transform: translateX(-50%);
  z-index: 6;
}

.h-rotate {
  width: 16px;
  height: 16px;
  left: 50%;
  top: -34px;
  transform: translateX(-50%);
  background: var(--panel);
  border: 1.6px solid var(--accent);
  border-radius: 50%;
  cursor: grab;
  box-shadow: var(--tap);
  display: grid;
  place-items: center;
  color: var(--accent);
}

.h-rotate svg {
  width: 10px;
  height: 10px;
}

/* ===== alignment controls (in the toolbar, ≥2 selected) ===== */
.align-group {
  display: flex;
  align-items: center;
  gap: 4px;
}

.align-group .lbl {
  font-size: 11px;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--faint);
  font-weight: 700;
  margin-right: 2px;
}

.align-btn {
  width: 32px;
  height: 32px;
  border: 1px solid var(--line-strong);
  background: var(--panel-2);
  border-radius: 8px;
  cursor: pointer;
  display: grid;
  place-items: center;
  color: var(--muted);
}

.align-btn:hover:not(:disabled) {
  border-color: var(--accent);
  color: var(--ink);
  background: var(--accent-soft);
}

.align-btn:disabled {
  opacity: 0.4;
  cursor: default;
}

.align-btn svg {
  display: block;
}

.ag-div {
  width: 1px;
  height: 22px;
  background: var(--line-strong);
  margin: 0 3px;
}

/* ===== floating mode / zoom bar (follows the active theme) ===== */
.mode-bar {
  position: absolute;
  left: 50%;
  bottom: 16px;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 3px;
  padding: 5px;
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: 12px;
  box-shadow: var(--shadow);
  z-index: 30;
}

.mode {
  min-width: 32px;
  height: 32px;
  border: none;
  background: transparent;
  border-radius: 8px;
  cursor: pointer;
  display: grid;
  place-items: center;
  color: var(--muted);
  font-family: inherit;
  font-size: 17px;
  font-weight: 700;
}

.mode:hover {
  background: color-mix(in srgb, var(--ink) 8%, transparent);
  color: var(--ink);
}

.mode.on {
  background: var(--accent);
  color: var(--accent-ink);
}

.mode-div {
  width: 1px;
  height: 20px;
  background: var(--line-strong);
  margin: 0 3px;
}

.zbtn {
  font-size: 18px;
}

.zlabel {
  min-width: 52px;
  height: 32px;
  border: none;
  background: transparent;
  border-radius: 8px;
  cursor: pointer;
  color: var(--muted);
  font-family: inherit;
  font-size: 13px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.zlabel:hover {
  background: color-mix(in srgb, var(--ink) 8%, transparent);
  color: var(--ink);
}

/* ===== inspector ===== */
.inspector {
  width: 320px;
  flex: none;
  border-left: 1px solid var(--line);
  background: var(--panel);
  overflow-y: auto;
  display: flex;
  flex-direction: column;
}

.insp-head {
  padding: 16px 18px 12px;
  border-bottom: 1px solid var(--line);
  display: flex;
  align-items: center;
  gap: 11px;
}

.insp-glyph {
  width: 34px;
  height: 34px;
  border-radius: 8px;
  background: var(--accent-soft);
  color: var(--accent);
  display: grid;
  place-items: center;
  flex: none;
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
  gap: 15px;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.field label {
  font-size: 12px;
  font-weight: 650;
  color: var(--muted);
}

.field-hint {
  margin: 0;
  font-size: 11.5px;
  line-height: 1.45;
  color: var(--faint);
}

.insp-foot-hint {
  margin-top: auto;
  padding: 14px 18px;
  border-top: 1px solid var(--line);
  font-size: 12px;
  line-height: 1.5;
  color: var(--faint);
}

.input,
.select {
  border: 1px solid var(--line-strong);
  background: var(--panel-2);
  border-radius: 8px;
  padding: 9px 11px;
  outline: none;
  width: 100%;
  font-family: inherit;
  font-size: inherit;
  color: inherit;
}

.input:focus,
.select:focus {
  border-color: var(--accent);
  box-shadow: 0 0 0 3px var(--accent-soft);
}

.num {
  font-variant-numeric: tabular-nums;
}

.grid2 {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}

.seg {
  display: flex;
  gap: 4px;
  background: var(--panel-2);
  border: 1px solid var(--line-strong);
  padding: 4px;
  border-radius: 9px;
}

.seg button {
  flex: 1;
  border: none;
  background: transparent;
  padding: 8px 6px;
  border-radius: 6px;
  cursor: pointer;
  color: var(--muted);
  font-weight: 650;
  font-size: 13px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  font-family: inherit;
}

.seg button:hover {
  color: var(--ink);
}

.seg button[aria-pressed="true"] {
  background: var(--panel);
  color: var(--ink);
  box-shadow: var(--tap);
}

.seg button svg {
  display: block;
}

.stepper {
  display: flex;
  align-items: stretch;
  border: 1px solid var(--line-strong);
  border-radius: 8px;
  overflow: hidden;
  background: var(--panel-2);
}

.stepper button {
  width: 40px;
  border: none;
  background: transparent;
  cursor: pointer;
  font-size: 18px;
  color: var(--muted);
  font-family: inherit;
}

.stepper button:hover {
  background: color-mix(in srgb, var(--ink) 5%, transparent);
  color: var(--ink);
}

.stepper input {
  flex: 1;
  min-width: 0;
  border: none;
  background: transparent;
  text-align: center;
  outline: none;
  font-weight: 700;
  font-family: inherit;
  color: inherit;
}

.row-toggle {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.row-toggle .rt-label {
  font-size: 13.5px;
  font-weight: 600;
}

.row-toggle .rt-hint {
  font-size: 11.5px;
  color: var(--faint);
}

.switch {
  position: relative;
  width: 42px;
  height: 25px;
  border-radius: 999px;
  background: var(--line-strong);
  border: none;
  cursor: pointer;
  transition: background 0.15s ease;
  flex: none;
}

.switch::after {
  content: "";
  position: absolute;
  top: 3px;
  left: 3px;
  width: 19px;
  height: 19px;
  border-radius: 50%;
  background: #fff;
  transition: transform 0.15s ease;
}

.switch[aria-checked="true"] {
  background: var(--accent);
}

.switch[aria-checked="true"]::after {
  transform: translateX(17px);
}

.switch.mixed {
  background: color-mix(in srgb, var(--accent) 45%, var(--line-strong));
}

.switch.mixed::after {
  transform: translateX(9px);
}

.geo {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
  border: 1px solid var(--line);
  border-radius: 9px;
  padding: 11px 12px;
  background: var(--panel-2);
}

.geo .g {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.geo .g span {
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--faint);
}

.geo .g b {
  font-size: 13px;
  font-weight: 700;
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
}

.toast {
  position: fixed;
  left: 50%;
  bottom: 26px;
  transform: translateX(-50%) translateY(20px);
  background: var(--ink);
  color: var(--bg);
  padding: 12px 18px;
  border-radius: 999px;
  font-size: 14px;
  font-weight: 650;
  box-shadow: var(--shadow);
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.2s, transform 0.2s;
  z-index: 60;
  display: flex;
  gap: 10px;
  align-items: center;
}

.toast.show {
  opacity: 1;
  transform: translateX(-50%) translateY(0);
}

@media (prefers-reduced-motion: reduce) {

  *,
  *::after {
    transition: none !important;
  }
}

@media (max-width: 1080px) {
  .work {
    flex-direction: column;
  }

  .inspector {
    width: auto;
    border-left: none;
    border-top: 1px solid var(--line);
    max-height: 46vh;
  }
}
</style>
