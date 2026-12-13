<script setup lang="ts" generic="T extends string">
// A small segmented control (controlled): the pressed segment is `modelValue`, a
// click emits `change` with the chosen value. Generic over the value union so the
// caller keeps type-safe options (e.g. rail position, tile size).
defineProps<{ options: { value: T; label: string }[]; modelValue: T }>();
defineEmits<{ change: [value: T] }>();
</script>

<template>
  <div class="iseg">
    <button
      v-for="o in options"
      :key="o.value"
      :aria-pressed="o.value === modelValue ? 'true' : 'false'"
      @click="$emit('change', o.value)"
    >
      {{ o.label }}
    </button>
  </div>
</template>

<style scoped>
.iseg {
  display: flex;
  gap: 4px;
  background: var(--panel-2);
  border: 1px solid var(--line-strong);
  padding: 4px;
  border-radius: 9px;
}
.iseg button {
  flex: 1;
  border: none;
  background: transparent;
  padding: 8px 6px;
  border-radius: 6px;
  cursor: pointer;
  color: var(--muted);
  font-weight: 650;
  font-size: 13px;
  font-family: inherit;
}
.iseg button:hover {
  color: var(--ink);
}
.iseg button[aria-pressed="true"] {
  background: var(--panel);
  color: var(--ink);
  box-shadow: var(--tap);
}
</style>
