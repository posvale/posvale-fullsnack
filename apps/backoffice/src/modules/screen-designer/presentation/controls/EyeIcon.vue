<script setup lang="ts">
// The tree's visibility glyph. `off` (an eye with a slash) is the "hide" affordance
// shown for a visible zone/slot; the plain eye is the "show" affordance for a
// hidden one — the same pairing the proto used.
defineProps<{ off: boolean }>();
</script>

<template>
  <svg
    v-if="off"
    viewBox="0 0 24 24"
    width="15"
    height="15"
    fill="none"
    stroke="currentColor"
    stroke-width="1.8"
    stroke-linecap="round"
    stroke-linejoin="round"
  >
    <path d="M3 3l18 18" />
    <path d="M10.6 5.1A9.5 9.5 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 3.8M6.3 6.3A17 17 0 0 0 2 12s3.5 7 10 7a9.4 9.4 0 0 0 4-.9" />
  </svg>
  <svg
    v-else
    viewBox="0 0 24 24"
    width="15"
    height="15"
    fill="none"
    stroke="currentColor"
    stroke-width="1.8"
    stroke-linecap="round"
    stroke-linejoin="round"
  >
    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
</template>
