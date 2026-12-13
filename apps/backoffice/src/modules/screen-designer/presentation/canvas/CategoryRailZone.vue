<script setup lang="ts">
// The category-rail `rail` component. Three renders of the same data: `lateral`
// (a vertical column, desktop), `tabs` (a horizontal strip when the rail's
// `position` prop is `top_tabs`, desktop), and `mobile` (the reflowed top tabs on
// the phone). Picking a category is canvas chrome (it repaints the grid), so the
// click stops propagation — it must not select the rail zone.
import type { SampleCategory } from "./sample-data";

defineProps<{
  mode: "lateral" | "tabs" | "mobile";
  showCounts: boolean;
  cats: SampleCategory[];
  activeCat: string;
}>();
defineEmits<{ setCat: [id: string] }>();
</script>

<template>
  <div v-if="mode === 'mobile'" class="m-tabs">
    <button
      v-for="c in cats"
      :key="c.id"
      class="cat"
      :class="{ sel: c.id === activeCat }"
      @click.stop="$emit('setCat', c.id)"
    >
      <span>{{ c.name }}</span>
    </button>
  </div>
  <div v-else class="s-rail" :class="{ astabs: mode === 'tabs' }">
    <div class="rt">Carta</div>
    <button
      v-for="c in cats"
      :key="c.id"
      class="cat"
      :class="{ sel: c.id === activeCat }"
      @click.stop="$emit('setCat', c.id)"
    >
      <span>{{ c.name }}</span>
      <span v-if="showCounts" class="cc">{{ c.n }}</span>
    </button>
  </div>
</template>

<style scoped>
.s-rail {
  background: var(--screen-panel);
  border-right: 1px solid var(--line);
  padding: 12px 10px;
  display: flex;
  flex-direction: column;
  gap: 5px;
  overflow: hidden;
  height: 100%;
}
.s-rail .rt {
  font-size: 10px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--faint);
  padding: 3px 10px 6px;
}
.s-rail.astabs {
  flex-direction: row;
  gap: 6px;
  border-right: none;
  border-bottom: 1px solid var(--line);
  padding: 10px 14px;
  overflow-x: auto;
  height: auto;
}
.s-rail.astabs .rt {
  display: none;
}
.cat {
  text-align: left;
  border: 1px solid transparent;
  background: transparent;
  padding: 11px 11px;
  border-radius: 9px;
  cursor: pointer;
  font-size: 14px;
  font-weight: 600;
  color: var(--muted);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  white-space: nowrap;
}
.cat:hover {
  background: var(--panel-2);
  color: var(--ink);
}
.cat.sel {
  background: var(--accent-soft);
  color: var(--ink);
  border-color: color-mix(in srgb, var(--accent) 30%, transparent);
  font-weight: 700;
}
.cat .cc {
  font-size: 11px;
  color: var(--faint);
  font-weight: 600;
}
.cat.sel .cc {
  color: var(--accent);
}
.astabs .cat {
  padding: 8px 13px;
  border: 1px solid var(--line);
  background: var(--panel-2);
}
.astabs .cat.sel {
  border-color: color-mix(in srgb, var(--accent) 40%, transparent);
}

/* mobile top tabs */
.m-tabs {
  display: flex;
  gap: 6px;
  padding: 10px 12px;
  overflow-x: auto;
  background: var(--screen-panel);
  border-bottom: 1px solid var(--line);
}
.m-tabs .cat {
  padding: 8px 13px;
  border: 1px solid var(--line);
  background: var(--panel-2);
  flex: none;
}
.m-tabs .cat.sel {
  border-color: color-mix(in srgb, var(--accent) 40%, transparent);
}
</style>
