<script setup lang="ts">
// An action slot's button grid on the canvas — the seamless SumUp look from the
// proto: buttons fill the cell (100% width, no radius, 1px seams). `row` is the
// single inline row the top bar uses; `grid` is the columned grid everywhere else
// (rows follow from the action count). Pay-purpose buttons are accent-tinted. It
// resolves ids → labels itself, so it only needs the chosen ids + the purpose.
import { computed } from "vue";
import type { ActionPurpose } from "../../domain/model/layout";
import { actionLabel } from "../../domain/model/action-catalog";

const props = defineProps<{
  purpose: ActionPurpose;
  actions: string[];
  variant: "row" | "grid";
  columns: number;
  /** Slimmer buttons for the top bar's inline slots. */
  compact?: boolean;
}>();

const buttons = computed(() =>
  props.actions.map((id) => ({ id, label: actionLabel(props.purpose, id) })),
);
const isPay = computed(() => props.purpose === "pay");
const gridStyle = computed(() => ({
  gridTemplateColumns: `repeat(${props.columns}, 1fr)`,
}));
</script>

<template>
  <div v-if="!buttons.length" :class="variant === 'row' ? 'act-row' : 'act-grid'">
    <button class="act-btn empty" disabled>Sin acciones</button>
  </div>
  <div v-else-if="variant === 'row'" class="act-row">
    <button
      v-for="b in buttons"
      :key="b.id"
      class="act-btn"
      :class="{ cobro: isPay, compact }"
    >
      {{ b.label }}
    </button>
  </div>
  <div v-else class="act-grid" :style="gridStyle">
    <button
      v-for="b in buttons"
      :key="b.id"
      class="act-btn"
      :class="{ cobro: isPay, compact }"
    >
      {{ b.label }}
    </button>
  </div>
</template>

<style scoped>
.act-grid {
  display: grid;
  gap: 1px;
  background: var(--line-strong);
  border-top: 1px solid var(--line-strong);
}
.act-row {
  display: flex;
  gap: 1px;
  background: var(--line-strong);
  border: 1px solid var(--line-strong);
  height: 34px;
  overflow: hidden;
  border-radius: 8px;
}
.act-btn {
  border: none;
  border-radius: 0;
  background: var(--panel-2);
  color: var(--ink);
  font-size: 13px;
  font-weight: 650;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding: 12px 8px;
  min-height: 46px;
  line-height: 1.2;
  width: 100%;
}
.act-btn:hover {
  background: color-mix(in srgb, var(--ink) 7%, var(--panel-2));
}
.act-btn.cobro {
  background: var(--accent-soft);
  color: var(--accent);
}
.act-btn.cobro:hover {
  background: color-mix(in srgb, var(--accent) 16%, var(--panel-2));
}
.act-btn.empty {
  color: var(--faint);
  font-weight: 500;
  cursor: default;
}
.act-btn.compact {
  padding: 0 13px;
  font-size: 12.5px;
  min-height: 0;
}
</style>
