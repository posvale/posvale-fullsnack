<script setup lang="ts">
// The category rail — the venta screen's left column. Ports the proto's `.rail`
// (sell-tender-terminal.html:116). Each entry shows the category name and its
// product count; the selected one carries the accent-soft highlight.
import type { Category } from "../../catalog/domain/model/category";

defineProps<{
  items: (Category & { count: number })[];
  activeCat: string;
}>();

defineEmits<{ select: [id: string] }>();
</script>

<template>
  <nav class="rail" aria-label="Categorías">
    <div class="rail-title">Carta</div>
    <button
      v-for="c in items"
      :key="c.id"
      class="cat"
      type="button"
      :aria-selected="c.id === activeCat"
      @click="$emit('select', c.id)"
    >
      <span>{{ c.name }}</span>
      <span class="count">{{ c.count }}</span>
    </button>
  </nav>
</template>

<style scoped>
.rail {
  background: var(--panel);
  border-right: 1px solid var(--line);
  padding: 12px 10px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  overflow-y: auto;
}
.rail-title {
  font-size: 11px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--faint);
  padding: 4px 10px 8px;
}
.cat {
  text-align: left;
  border: 1px solid transparent;
  background: transparent;
  padding: 13px 12px;
  border-radius: var(--radius-sm);
  cursor: pointer;
  font-size: 15px;
  font-weight: 600;
  color: var(--muted);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.cat:hover {
  background: var(--panel-2);
  color: var(--ink);
}
.cat[aria-selected="true"] {
  background: var(--accent-soft);
  color: var(--ink);
  border-color: color-mix(in srgb, var(--accent) 30%, transparent);
  font-weight: 700;
}
.cat .count {
  font-size: 12px;
  color: var(--faint);
  font-weight: 600;
}
.cat[aria-selected="true"] .count {
  color: var(--accent);
}
</style>
