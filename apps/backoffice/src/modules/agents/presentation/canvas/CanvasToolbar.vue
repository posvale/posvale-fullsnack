<script setup lang="ts">
// The floating bottom-center canvas toolbar (Figma-style): the Select/Hand tools
// (V/H) that govern whether a pane-drag marquees or pans, and a zoom control with
// presets + fit (the old bottom-left bar folded in here). Auto-organize moved up
// to the top action bar. Purely presentational — it emits intent; FlowCanvas owns
// the Vue Flow store.
import { onBeforeUnmount, onMounted, ref } from "vue";

export type CanvasTool = "select" | "pan";
export type ZoomCmd = "in" | "out" | "fit" | number;

const props = defineProps<{ tool: CanvasTool; zoom: number }>();
const emit = defineEmits<{
  "update:tool": [CanvasTool];
  zoom: [ZoomCmd];
}>();

const menuOpen = ref(false);
const pct = () => Math.round(props.zoom * 100);

function pick(cmd: ZoomCmd): void {
  emit("zoom", cmd);
  menuOpen.value = false;
}

function onDocPointer(e: PointerEvent): void {
  if (!(e.target as HTMLElement)?.closest?.(".ct-zoom")) menuOpen.value = false;
}
onMounted(() => document.addEventListener("pointerdown", onDocPointer, true));
onBeforeUnmount(() => document.removeEventListener("pointerdown", onDocPointer, true));
</script>

<template>
  <div class="toolbar">
    <button
      class="tool"
      :class="{ active: tool === 'select' }"
      title="Seleccionar (V)"
      aria-label="Herramienta seleccionar"
      @click="emit('update:tool', 'select')"
    >
      <UIcon name="i-lucide-mouse-pointer-2" />
    </button>
    <button
      class="tool"
      :class="{ active: tool === 'pan' }"
      title="Mover lienzo (H · barra espaciadora)"
      aria-label="Herramienta mover lienzo"
      @click="emit('update:tool', 'pan')"
    >
      <UIcon name="i-lucide-hand" />
    </button>

    <span class="sep" />

    <div class="ct-zoom">
      <button class="zoom-btn" title="Zoom" @click="menuOpen = !menuOpen">
        {{ pct() }}%
        <UIcon name="i-lucide-chevron-down" class="chev" />
      </button>
      <div v-if="menuOpen" class="zoom-menu">
        <button @click="pick('in')">Acercar</button>
        <button @click="pick('out')">Alejar</button>
        <button @click="pick('fit')">Ajustar a pantalla</button>
        <div class="mdiv" />
        <button @click="pick(0.5)">50 %</button>
        <button @click="pick(1)">100 %</button>
        <button @click="pick(2)">200 %</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.toolbar {
  position: absolute;
  bottom: 16px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 15;
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 5px 6px;
  background: var(--panel);
  border: 1px solid var(--line-strong);
  border-radius: 12px;
  box-shadow: var(--shadow);
}
.tool {
  width: 34px;
  height: 34px;
  display: grid;
  place-items: center;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: var(--muted);
  cursor: pointer;
  font-size: 17px;
}
.tool:hover {
  background: var(--bg);
  color: var(--ink);
}
.tool.active {
  background: var(--accent);
  color: var(--on-accent, #fff);
}
.sep {
  width: 1px;
  align-self: stretch;
  margin: 4px 3px;
  background: var(--line);
}
.ct-zoom {
  position: relative;
}
.zoom-btn {
  display: flex;
  align-items: center;
  gap: 3px;
  height: 34px;
  padding: 0 9px;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: var(--ink);
  cursor: pointer;
  font-family: inherit;
  font-size: 13px;
  font-weight: 650;
  font-variant-numeric: tabular-nums;
}
.zoom-btn:hover {
  background: var(--bg);
}
.chev {
  font-size: 14px;
  color: var(--muted);
}
.zoom-menu {
  position: absolute;
  bottom: calc(100% + 8px);
  left: 50%;
  transform: translateX(-50%);
  width: 176px;
  display: flex;
  flex-direction: column;
  gap: 1px;
  padding: 5px;
  background: var(--panel);
  border: 1px solid var(--line-strong);
  border-radius: 10px;
  box-shadow: var(--shadow);
}
.zoom-menu button {
  text-align: left;
  padding: 7px 9px;
  border: none;
  background: transparent;
  border-radius: 7px;
  cursor: pointer;
  font-family: inherit;
  font-size: 13px;
  font-weight: 600;
  color: var(--ink);
}
.zoom-menu button:hover {
  background: var(--bg);
}
.mdiv {
  height: 1px;
  margin: 4px 2px;
  background: var(--line);
}
</style>
