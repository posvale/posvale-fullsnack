<script setup lang="ts">
// The canvas right-click menu: a floating, submenu-capable action list shown at
// the pointer for the pane, a single node, or a multi-node selection. Purely
// presentational — it renders the items the canvas hands it and emits the chosen
// item id; FlowCanvas owns what each id does. Mirrors the ConnectDropMenu idiom
// (fixed position, close on outside pointerdown / Escape).
import { onMounted, onBeforeUnmount, ref } from "vue";

export interface CtxItem {
  /** Action id dispatched on click (ignored for a divider or a submenu parent). */
  id: string;
  label?: string;
  icon?: string;
  disabled?: boolean;
  /** Render in the danger tone (e.g. Eliminar). */
  danger?: boolean;
  /** A one-level flyout submenu (e.g. Alinear ▸, Auto-organizar ▸). */
  children?: CtxItem[];
  /** A horizontal separator — all other fields ignored. */
  divider?: boolean;
}

defineProps<{ x: number; y: number; items: CtxItem[] }>();
const emit = defineEmits<{ select: [id: string]; close: [] }>();

const openSub = ref<string | null>(null);

function choose(item: CtxItem): void {
  if (item.disabled || item.divider) return;
  if (item.children?.length) {
    openSub.value = openSub.value === item.id ? null : item.id;
    return;
  }
  emit("select", item.id);
}

function onDocPointer(e: PointerEvent): void {
  if (!(e.target as HTMLElement)?.closest?.(".ctxm")) emit("close");
}
function onKey(e: KeyboardEvent): void {
  if (e.key === "Escape") emit("close");
}
onMounted(() => {
  document.addEventListener("pointerdown", onDocPointer, true);
  document.addEventListener("keydown", onKey, true);
});
onBeforeUnmount(() => {
  document.removeEventListener("pointerdown", onDocPointer, true);
  document.removeEventListener("keydown", onKey, true);
});
</script>

<template>
  <div class="ctxm" :style="{ left: x + 'px', top: y + 'px' }">
    <template v-for="(item, i) in items" :key="item.divider ? `d${i}` : item.id">
      <div v-if="item.divider" class="ctxm-div" />
      <div v-else class="ctxm-row" @mouseenter="openSub = item.children ? item.id : null">
        <button
          class="ctxm-item"
          :class="{ danger: item.danger, disabled: item.disabled, 'has-sub': !!item.children }"
          :disabled="item.disabled"
          @click="choose(item)"
        >
          <UIcon v-if="item.icon" :name="item.icon" class="ctxm-ic" />
          <span class="ctxm-lbl">{{ item.label }}</span>
          <UIcon v-if="item.children" name="i-lucide-chevron-right" class="ctxm-chev" />
        </button>
        <div v-if="item.children && openSub === item.id" class="ctxm-sub">
          <button
            v-for="sub in item.children"
            :key="sub.id"
            class="ctxm-item"
            :class="{ danger: sub.danger, disabled: sub.disabled }"
            :disabled="sub.disabled"
            @click="choose(sub)"
          >
            <UIcon v-if="sub.icon" :name="sub.icon" class="ctxm-ic" />
            <span class="ctxm-lbl">{{ sub.label }}</span>
          </button>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
.ctxm {
  position: fixed;
  z-index: 40;
  min-width: 190px;
  padding: 5px;
  display: flex;
  flex-direction: column;
  gap: 1px;
  background: var(--panel);
  border: 1px solid var(--line-strong);
  border-radius: 12px;
  box-shadow: var(--shadow);
}
.ctxm-row {
  position: relative;
}
.ctxm-item {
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
.ctxm-item:hover:not(.disabled) {
  background: var(--bg);
}
.ctxm-item.disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
.ctxm-item.danger {
  color: var(--danger);
}
.ctxm-ic {
  font-size: 16px;
  color: var(--muted);
  flex: none;
}
.ctxm-item.danger .ctxm-ic {
  color: var(--danger);
}
.ctxm-lbl {
  flex: 1;
  white-space: nowrap;
}
.ctxm-chev {
  font-size: 15px;
  color: var(--muted);
  margin-left: 6px;
}
.ctxm-div {
  height: 1px;
  margin: 4px 2px;
  background: var(--line);
}
/* one-level flyout — opens to the right of its row */
.ctxm-sub {
  position: absolute;
  top: -5px;
  left: calc(100% + 4px);
  min-width: 200px;
  padding: 5px;
  display: flex;
  flex-direction: column;
  gap: 1px;
  background: var(--panel);
  border: 1px solid var(--line-strong);
  border-radius: 12px;
  box-shadow: var(--shadow);
}
</style>
