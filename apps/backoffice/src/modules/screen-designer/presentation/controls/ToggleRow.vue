<script setup lang="ts">
// A labelled on/off switch row (controlled): shows `modelValue`, emits `change`
// with the flipped value on click. The parent commits through the repository, so
// the switch reflects the store — never its own local state.
defineProps<{ label: string; hint?: string; modelValue: boolean }>();
const emit = defineEmits<{ change: [value: boolean] }>();
</script>

<template>
  <div class="row-toggle">
    <div>
      <div class="rt-label">{{ label }}</div>
      <div v-if="hint" class="rt-hint">{{ hint }}</div>
    </div>
    <button
      class="switch"
      role="switch"
      :aria-checked="modelValue ? 'true' : 'false'"
      @click="emit('change', !modelValue)"
    />
  </div>
</template>

<style scoped>
.row-toggle {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.rt-label {
  font-size: 13.5px;
  font-weight: 600;
}
.rt-hint {
  font-size: 11.5px;
  color: var(--faint);
}
.switch {
  position: relative;
  width: 42px;
  height: 25px;
  border-radius: 999px;
  background: var(--line-strong);
  border: none;
  cursor: pointer;
  transition: background 0.15s ease;
  flex: none;
}
.switch::after {
  content: "";
  position: absolute;
  top: 3px;
  left: 3px;
  width: 19px;
  height: 19px;
  border-radius: 50%;
  background: #fff;
  transition: transform 0.15s ease;
}
.switch[aria-checked="true"] {
  background: var(--accent);
}
.switch[aria-checked="true"]::after {
  transform: translateX(17px);
}
</style>
