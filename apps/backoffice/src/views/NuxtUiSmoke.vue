<script setup lang="ts">
// TEMPORARY smoke test for design-system ticket 01 — proves Nuxt UI v4 renders
// in this Vite + Vue 3 (non-Nuxt) app: free components (UButton/UInput/UBadge)
// AND an ex-Pro one (UPageCard/UColorPicker) with no license gate. Delete once
// the adoption is proven and the reference screen (ticket 06) supersedes it.
// Components are auto-imported by the @nuxt/ui/vite plugin — no imports needed.
import { ref } from "vue";

const name = ref("");
const color = ref("#12715a");
</script>

<template>
  <UApp>
    <div style="max-width: 640px; margin: 40px auto; display: grid; gap: 20px">
      <h1 style="font-size: 20px; font-weight: 600">Nuxt UI v4 smoke test</h1>

      <!-- Free components -->
      <div style="display: flex; gap: 12px; align-items: center; flex-wrap: wrap">
        <UButton color="primary" icon="i-lucide-check">Primary</UButton>
        <UButton color="neutral" variant="outline">Neutral</UButton>
        <UBadge color="success" variant="subtle">free tier</UBadge>
      </div>
      <UInput v-model="name" placeholder="UInput — type here" icon="i-lucide-search" />
      <p v-if="name">Hello, {{ name }}</p>

      <!-- Ex-Pro components (were paid before the Sept 2025 unify) -->
      <UPageCard
        title="UPageCard (ex-Pro)"
        description="Rendering with no license gate proves the full 125+ catalog is available."
      >
        <UColorPicker v-model="color" />
        <p style="margin-top: 8px; font-size: 13px">picked: {{ color }}</p>
      </UPageCard>
    </div>
  </UApp>
</template>
