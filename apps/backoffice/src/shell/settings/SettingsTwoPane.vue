<script setup lang="ts">
// The two-pane settings menu — a grouped left sub-nav + a right pane (wayfinder
// map #33, #35). The unified surface's rail now shows every group (Personal /
// Restaurante / Dispositivos / Sistema) with an uppercase heading above each
// cluster (Linear Preferences idiom), replacing the old flat per-surface list.
// The right pane is a padded, max-width card column with a section head; the
// active section's cards fill the default slot.
import type { SettingsGroup } from "../../lib/settings-nav";

defineProps<{
  groups: SettingsGroup[];
  current: string;
  title?: string;
  subtitle?: string;
}>();

defineEmits<{ select: [key: string] }>();
</script>

<template>
  <div class="twopane">
    <nav class="rail">
      <div v-for="g in groups" :key="g.label" class="rail-group">
        <p class="rail-label">{{ g.label }}</p>
        <button
          v-for="s in g.sections"
          :key="s.key"
          type="button"
          class="rail-item"
          :class="{ sel: s.key === current }"
          @click="$emit('select', s.key)"
        >
          <UIcon :name="s.icon" class="rail-ic" />
          {{ s.label }}
        </button>
      </div>
      <slot name="rail-extra" />
    </nav>

    <section class="pane">
      <div class="pane-inner">
        <header v-if="title" class="pane-head">
          <h1>{{ title }}</h1>
          <p v-if="subtitle">{{ subtitle }}</p>
        </header>
        <slot />
      </div>
    </section>
  </div>
</template>

<style scoped>
.twopane {
  flex: 1;
  min-width: 0;
  display: flex;
}
.rail {
  flex: none;
  width: 250px;
  border-right: 1px solid var(--ui-border);
  background: var(--ui-bg-muted);
  padding: 16px 12px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.rail-group + .rail-group {
  margin-top: 14px;
}
.rail-label {
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.07em;
  text-transform: uppercase;
  color: var(--ui-text-dimmed);
  padding: 4px 8px 6px;
}
.rail-item {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 8px 9px;
  border-radius: 8px;
  font: inherit;
  font-size: 13.5px;
  font-weight: 500;
  color: var(--ui-text-toned);
  background: none;
  border: none;
  cursor: pointer;
  text-align: left;
}
.rail-item:hover {
  background: var(--ui-bg-elevated);
  color: var(--ui-text-highlighted);
}
.rail-item.sel {
  background: var(--ui-bg-accented);
  color: var(--ui-text-highlighted);
  font-weight: 600;
}
.rail-ic {
  width: 18px;
  height: 18px;
  flex: none;
}
.pane {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  overflow-y: auto;
  padding: 34px 40px 80px;
}
.pane-inner {
  max-width: 680px;
  margin: 0 auto;
  width: 100%;
}
.pane-head {
  margin-bottom: 22px;
}
.pane-head h1 {
  margin: 0 0 2px;
  font-size: 22px;
  font-weight: 650;
  letter-spacing: -0.01em;
  color: var(--ui-text-highlighted);
}
.pane-head p {
  margin: 0;
  color: var(--ui-text-muted);
  font-size: 13.5px;
}
</style>
