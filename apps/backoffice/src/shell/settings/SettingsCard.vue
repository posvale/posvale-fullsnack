<script setup lang="ts">
// A settings card — the bordered, rounded container that holds a run of
// `SettingRow`s (wayfinder #31; reused by system content #30). Rows draw their
// own top dividers, so this is just the frame.
</script>

<template>
  <div class="settings-card">
    <slot />
  </div>
</template>

<style scoped>
.settings-card {
  background: var(--ui-bg);
  border: 1px solid var(--ui-border);
  border-radius: 12px;
  overflow: hidden;
}
.settings-card + .settings-card {
  margin-top: 18px;
}
</style>
