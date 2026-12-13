<script setup lang="ts">
// One setting inside a `SettingsCard`: a label (+ optional description) on the
// left, the control in the default slot on the right (wayfinder #31; reused by
// #30). Wraps on narrow widths so long controls don't crush the label.
defineProps<{ title: string; description?: string }>();
</script>

<template>
  <div class="row">
    <div class="rl">
      <b>{{ title }}</b>
      <span v-if="description">{{ description }}</span>
    </div>
    <div class="rc"><slot /></div>
  </div>
</template>

<style scoped>
.row {
  display: flex;
  align-items: center;
  gap: 18px;
  padding: 14px 18px;
  border-top: 1px solid var(--ui-border-muted);
  flex-wrap: wrap;
}
.row:first-child {
  border-top: none;
}
.rl {
  flex: 1;
  min-width: 180px;
}
.rl b {
  display: block;
  color: var(--ui-text-highlighted);
  font-weight: 550;
  font-size: 13.5px;
}
.rl span {
  display: block;
  color: var(--ui-text-muted);
  font-size: 12.5px;
  margin-top: 1px;
}
.rc {
  flex: none;
}
</style>
