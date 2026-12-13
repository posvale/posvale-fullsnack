<script setup lang="ts">
// A selectable region on the canvas — the dashed hover outline, the corner label,
// and the accent outline when selected, straight from the proto. Wraps a zone's
// (or an action slot's) component; clicking it selects that region and stops
// propagation, so clicking a nested slot never also selects its parent zone. The
// caller owns the identity: it binds `@select` to the right selection and passes
// flex `style` through (it falls through to the root `.region`).
defineProps<{ label: string; selected?: boolean }>();
defineEmits<{ select: [] }>();
</script>

<template>
  <div class="region" :class="{ sel: selected }" @click.stop="$emit('select')">
    <span class="rlabel">{{ label }}</span>
    <slot />
  </div>
</template>

<style scoped>
.region {
  position: relative;
  min-width: 0;
  min-height: 0;
}
.region > .rlabel {
  position: absolute;
  top: 6px;
  left: 8px;
  z-index: 8;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  padding: 2px 7px;
  border-radius: 6px;
  background: color-mix(in srgb, var(--panel) 88%, transparent);
  color: var(--muted);
  border: 1px solid var(--line);
  opacity: 0;
  transition: opacity 0.12s ease;
  pointer-events: none;
  white-space: nowrap;
}
.region:hover > .rlabel {
  opacity: 1;
}
.region:hover {
  outline: 1.5px dashed color-mix(in srgb, var(--accent) 55%, transparent);
  outline-offset: -1px;
  cursor: pointer;
  border-radius: 4px;
}
.region.sel {
  outline: 2px solid var(--accent);
  outline-offset: -2px;
  border-radius: 4px;
}
.region.sel > .rlabel {
  opacity: 1;
  background: var(--accent);
  color: var(--accent-ink);
  border-color: var(--accent);
}
</style>
