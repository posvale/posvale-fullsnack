<script setup lang="ts">
// The connect-drop node picker: drag a node's output handle onto empty canvas and
// this floating, searchable menu appears at the drop point to choose what to add
// (n8n-style). Emits the chosen palette item; the canvas creates the node there
// and wires the edge. Purely presentational — no flow knowledge beyond the list.
import { computed, onMounted, onBeforeUnmount, ref } from "vue";
import { paletteItems, type PaletteItem } from "../palette/palette-items";

defineProps<{ x: number; y: number }>();
const emit = defineEmits<{ select: [item: PaletteItem]; close: [] }>();

const items = paletteItems();
const query = ref("");
const searchEl = ref<HTMLInputElement | null>(null);
const activeIdx = ref(0);

const filtered = computed(() => {
  const q = query.value.trim().toLowerCase();
  const list = q
    ? items.filter((i) => i.label.toLowerCase().includes(q) || i.group.toLowerCase().includes(q))
    : items;
  return list;
});

function choose(item: PaletteItem | undefined): void {
  if (item) emit("select", item);
}
function onKeydown(e: KeyboardEvent): void {
  if (e.key === "Escape") return emit("close");
  if (e.key === "ArrowDown") {
    activeIdx.value = Math.min(activeIdx.value + 1, filtered.value.length - 1);
    e.preventDefault();
  } else if (e.key === "ArrowUp") {
    activeIdx.value = Math.max(activeIdx.value - 1, 0);
    e.preventDefault();
  } else if (e.key === "Enter") {
    choose(filtered.value[activeIdx.value]);
    e.preventDefault();
  }
}

// Close on any outside pointerdown.
function onDocPointer(e: PointerEvent): void {
  if (!(e.target as HTMLElement)?.closest?.(".cdm")) emit("close");
}
onMounted(() => {
  searchEl.value?.focus();
  document.addEventListener("pointerdown", onDocPointer, true);
});
onBeforeUnmount(() => document.removeEventListener("pointerdown", onDocPointer, true));
</script>

<template>
  <div class="cdm" :style="{ left: x + 'px', top: y + 'px' }" @keydown="onKeydown">
    <input
      ref="searchEl"
      v-model="query"
      class="cdm-search"
      type="text"
      placeholder="Añadir nodo…"
      @input="activeIdx = 0"
    />
    <div class="cdm-list">
      <button
        v-for="(item, i) in filtered"
        :key="item.kind === 'node' ? item.type : item.bundleRef"
        class="cdm-item"
        :class="{ active: i === activeIdx }"
        @mouseenter="activeIdx = i"
        @click="choose(item)"
      >
        <span class="cdm-ic" :class="item.kind === 'capability' ? item.access : ''">
          <UIcon :name="item.icon" />
        </span>
        <span class="cdm-lbl">{{ item.label }}</span>
      </button>
      <p v-if="!filtered.length" class="cdm-empty">Sin resultados</p>
    </div>
  </div>
</template>

<style scoped>
.cdm {
  position: fixed;
  z-index: 40;
  width: 220px;
  max-height: 320px;
  display: flex;
  flex-direction: column;
  background: var(--panel);
  border: 1px solid var(--line-strong);
  border-radius: 12px;
  box-shadow: var(--shadow);
  overflow: hidden;
}
.cdm-search {
  font-family: inherit;
  font-size: 13px;
  color: var(--ink);
  background: var(--panel-2);
  border: none;
  border-bottom: 1px solid var(--line);
  padding: 9px 11px;
  outline: none;
}
.cdm-list {
  overflow-y: auto;
  padding: 5px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.cdm-item {
  display: flex;
  align-items: center;
  gap: 9px;
  width: 100%;
  text-align: left;
  padding: 7px 8px;
  border: none;
  background: transparent;
  border-radius: 8px;
  cursor: pointer;
  font-family: inherit;
  font-size: 13px;
  font-weight: 650;
  color: var(--ink);
}
.cdm-item.active {
  background: var(--bg);
}
.cdm-ic {
  width: 22px;
  height: 22px;
  border-radius: 6px;
  display: grid;
  place-items: center;
  background: var(--panel-2);
  color: var(--ink);
  flex: none;
}
.cdm-ic.read {
  color: #3c79a0;
}
.cdm-ic.write {
  color: var(--danger);
}
.cdm-empty {
  padding: 10px;
  font-size: 12.5px;
  color: var(--muted);
  text-align: center;
}
</style>
