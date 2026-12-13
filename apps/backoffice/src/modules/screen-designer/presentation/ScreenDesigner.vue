<script setup lang="ts">
// «Pantallas» — the service-screen designer (ticket 02), ported from the validated
// proto onto the layout-as-data seam (ticket 01). A full-height editor: a toolbar
// (screen name · desktop/mobile · zoom · Preview/Save stubs · reset), the zone
// tree on the left, the populated sell screen in the middle, and the inspector on
// the right. It owns the shared view-model and hands it to the three panes; every
// edit routes through `ScreenLayoutRepository`, so the mock mutates the reactive
// layout in place and the canvas re-renders live. Preview / Save are stubs — in
// the mock nothing is "saved", edits are live (as the schema editor's Save is).
import { nextTick, onMounted, onUnmounted, ref, watch } from "vue";
import { useScreenDesigner, type Selection } from "./useScreenDesigner";
import ZoneTree from "./ZoneTree.vue";
import Inspector from "./Inspector.vue";
import SellScreenCanvas from "./canvas/SellScreenCanvas.vue";
import ScreenPanel from "../../../shell/ScreenPanel.vue";

const vm = useScreenDesigner();
const {
  layout,
  selection,
  device,
  zoom,
  activeCat,
  mobileSheet,
  loading,
  error,
  selectZone,
  selectSlot,
  clearSelection,
  setActiveCat,
  toggleMobileSheet,
  setDevice,
  zoomIn,
  zoomOut,
  reset,
} = vm;

// Route the canvas's structured selection to the right view-model call.
function onSelect(sel: Exclude<Selection, null>): void {
  if (sel.kind === "zone") selectZone(sel.zoneKey);
  else selectSlot(sel.zoneKey, sel.slotKey);
}

// Fit-to-width zoom: observe the canvas viewport and re-fit until the user zooms
// by hand (the view-model latches `userZoomed`).
const wrapEl = ref<HTMLElement | null>(null);
let ro: ResizeObserver | null = null;
function fit(): void {
  if (wrapEl.value) vm.fitZoom(wrapEl.value.clientWidth);
}

onMounted(async () => {
  await vm.load();
  await nextTick();
  fit();
  ro = new ResizeObserver(() => fit());
  if (wrapEl.value) ro.observe(wrapEl.value);
});
onUnmounted(() => ro?.disconnect());
// Switching device resets the fit; re-fit once the frame has swapped.
watch(device, () => nextTick(fit));

// Preview / Save are stubs — surface a transient toast, change nothing.
const toast = ref<string | null>(null);
let toastTimer: ReturnType<typeof setTimeout> | null = null;
function flash(message: string): void {
  toast.value = message;
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toast.value = null), 2200);
}
</script>

<template>
  <ScreenPanel>
    <!-- Screen name → navbar title (was the toolbar <h1>, #5/#8). -->
    <template #title>
      <span class="pnl-name">Pantallas</span>
      <span class="pnl-sub">
        {{ device === "mobile" ? "Diseño mobile · responsive (reflow automático)" : "Diseño desktop · responsive" }}
      </span>
    </template>

    <!-- Primary actions → navbar right. -->
    <template #actions>
      <UButton
        icon="i-lucide-play"
        color="neutral"
        variant="ghost"
        @click="flash('Vista previa a pantalla completa (stub)')"
      >
        Vista previa
      </UButton>
      <UButton
        color="primary"
        @click="flash('Las ediciones son en vivo — nada que guardar')"
      >
        Guardar
      </UButton>
      <UButton
        icon="i-lucide-rotate-ccw"
        color="neutral"
        variant="ghost"
        title="Restablecer al diseño de fábrica"
        aria-label="Restablecer al diseño de fábrica"
        @click="reset"
      />
    </template>

    <!-- View controls (device · zoom) → sub-toolbar. -->
    <template #toolbar>
      <div class="tools">
        <div class="seg" role="tablist" aria-label="Dispositivo">
          <button :aria-pressed="device === 'desktop'" @click="setDevice('desktop')">
            🖥️ Desktop
          </button>
          <button :aria-pressed="device === 'mobile'" @click="setDevice('mobile')">
            📱 Mobile <span class="mode-tag">responsive</span>
          </button>
        </div>

        <div class="zoombar" aria-label="Zoom">
          <button title="Alejar" aria-label="Alejar" @click="zoomOut">−</button>
          <span class="zlbl">{{ Math.round(zoom * 100) }}%</span>
          <button title="Acercar" aria-label="Acercar" @click="zoomIn">＋</button>
        </div>
      </div>
    </template>

    <section class="body">
    <div v-if="error" class="err">{{ error }}</div>

    <!-- designer: tree · canvas · inspector -->
    <div class="designer">
      <ZoneTree :vm="vm" />

      <div ref="wrapEl" class="canvas-wrap" @click.self="clearSelection">
        <div class="stage" :style="{ zoom }" @click.self="clearSelection">
          <SellScreenCanvas
            v-if="layout"
            :layout="layout"
            :device="device"
            :active-cat="activeCat"
            :mobile-sheet="mobileSheet"
            :selection="selection"
            @select="onSelect"
            @set-cat="setActiveCat"
            @toggle-sheet="toggleMobileSheet"
          />
          <div v-else-if="loading" class="loading">Cargando…</div>
        </div>
      </div>

      <Inspector :vm="vm" />
    </div>

    <transition name="toast">
      <div v-if="toast" class="toast">{{ toast }}</div>
    </transition>
    </section>
  </ScreenPanel>
</template>

<style scoped>
/* The body fills the panel; the designer card owns the remaining height. The
   screen title / actions / view-controls now live in the ScreenPanel navbar
   (#5/#8). */
.body {
  height: 100%;
  display: flex;
  flex-direction: column;
  min-height: 0;
}

/* Navbar title slot: screen name + the device sub-label. */
.pnl-name {
  font-weight: 800;
  letter-spacing: -0.02em;
  margin-right: 8px;
}
.pnl-sub {
  font-size: 12px;
  font-weight: 500;
  color: var(--muted);
}

/* Sub-toolbar: the device toggle + zoom, pinned left. */
.tools {
  display: flex;
  align-items: center;
  gap: 14px;
}
.seg {
  display: flex;
  gap: 3px;
  background: var(--panel-2);
  border: 1px solid var(--line-strong);
  padding: 3px;
  border-radius: 10px;
}
.seg button {
  border: none;
  background: transparent;
  padding: 7px 13px;
  border-radius: 7px;
  cursor: pointer;
  color: var(--muted);
  font-weight: 650;
  font-size: 13px;
  display: flex;
  align-items: center;
  gap: 7px;
  font-family: inherit;
}
.seg button:hover {
  color: var(--ink);
}
.seg button[aria-pressed="true"] {
  background: var(--panel);
  color: var(--ink);
  box-shadow: var(--tap);
  font-weight: 750;
}
.seg .mode-tag {
  font-size: 10px;
  padding: 1px 5px;
  border-radius: 5px;
  background: var(--accent-soft);
  color: var(--accent);
  font-weight: 800;
  letter-spacing: 0.02em;
}
.zoombar {
  display: flex;
  align-items: center;
  gap: 2px;
  background: var(--panel-2);
  border: 1px solid var(--line-strong);
  border-radius: 9px;
  padding: 3px;
}
.zoombar button {
  width: 30px;
  height: 28px;
  border: none;
  background: transparent;
  cursor: pointer;
  color: var(--muted);
  font-size: 16px;
  border-radius: 6px;
  font-family: inherit;
}
.zoombar button:hover {
  color: var(--ink);
  background: color-mix(in srgb, var(--ink) 5%, transparent);
}
.zoombar .zlbl {
  min-width: 44px;
  text-align: center;
  font-size: 12.5px;
  font-weight: 700;
  color: var(--muted);
}

.err {
  padding: 10px 12px;
  margin-bottom: 12px;
  border-radius: 9px;
  background: var(--danger-soft);
  color: var(--danger);
  font-size: 13px;
  font-weight: 600;
  flex: none;
}

/* designer 3-pane */
.designer {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: 234px 1fr 320px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  overflow: hidden;
  background: var(--panel);
}
.canvas-wrap {
  overflow: auto;
  background: var(--bg);
  display: grid;
  place-items: start center;
  padding: 30px 26px;
  background-image: radial-gradient(
    color-mix(in srgb, var(--ink) 7%, transparent) 1px,
    transparent 1px
  );
  background-size: 22px 22px;
}
.stage {
  transition: zoom 0.12s ease;
}
.loading {
  color: var(--faint);
  font-size: 14px;
  padding: 40px;
}

/* toast */
.toast {
  position: fixed;
  left: 50%;
  bottom: 26px;
  transform: translateX(-50%);
  background: var(--ink);
  color: var(--bg);
  padding: 12px 18px;
  border-radius: 999px;
  font-size: 14px;
  font-weight: 650;
  box-shadow: var(--shadow);
  z-index: 60;
}
.toast-enter-active,
.toast-leave-active {
  transition: opacity 0.2s, transform 0.2s;
}
.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translateX(-50%) translateY(20px);
}

@media (max-width: 1100px) {
  .designer {
    grid-template-columns: 200px 1fr;
  }
  /* the inspector is a child component — reach its root to hide it */
  .designer > :deep(.inspector) {
    display: none;
  }
}
</style>
