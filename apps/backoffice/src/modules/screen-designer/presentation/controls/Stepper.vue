<script setup lang="ts">
// A clamped −/＋ number stepper (controlled): shows `modelValue`, emits `change`
// with the next in-bounds value. Used for grid columns and the zone/slot spans
// (portions of the 12-grid); the parent commits it through the repository.
const props = defineProps<{ modelValue: number; min: number; max: number }>();
const emit = defineEmits<{ change: [value: number] }>();

function step(delta: number): void {
  const next = Math.max(props.min, Math.min(props.max, props.modelValue + delta));
  if (next !== props.modelValue) emit("change", next);
}
</script>

<template>
  <div class="stepper">
    <button :disabled="modelValue <= min" @click="step(-1)">−</button>
    <div class="sval num">{{ modelValue }}</div>
    <button :disabled="modelValue >= max" @click="step(1)">＋</button>
  </div>
</template>

<style scoped>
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
.stepper button:hover:not(:disabled) {
  background: color-mix(in srgb, var(--ink) 5%, transparent);
  color: var(--ink);
}
.stepper button:disabled {
  opacity: 0.4;
  cursor: default;
}
.sval {
  flex: 1;
  display: grid;
  place-items: center;
  font-weight: 700;
}
.num {
  font-variant-numeric: tabular-nums;
}
</style>
