<script setup lang="ts">
// The backoffice mounts one of two chromes, chosen by the current route:
//   • normal app routes → AdminShell (sidebar + content)
//   • `meta.takeover` routes (the settings surfaces) → a bare RouterView, so the
//     surface owns the whole viewport with no sidebar behind it (wayfinder #29).
// AdminShell carries its own RouterView for app routes; only one of the two
// RouterViews is mounted at a time, so vue-router always resolves cleanly.
import { computed } from "vue";
import { useRoute } from "vue-router";
import AdminShell from "./shell/AdminShell.vue";
import { useAppearance } from "./shell/useAppearance";

const route = useRoute();
const isTakeover = computed(() => route.meta.takeover === true);

// Stamp `data-theme` on <html> app-wide, on every route. This used to be a side
// effect of UserMenu calling useAppearance() (always mounted in the sidebar);
// the appearance control now lives inside «Ajustes de usuario» (#31), which is
// NOT mounted on normal pages — so the root must own the stamping, or the
// persisted light/dark choice wouldn't apply outside the settings surface.
useAppearance();
</script>

<template>
  <!-- UApp hosts the Nuxt UI overlay/toast/tooltip portals the shell now uses
       (⌘K command palette, the mobile sidebar slideover, kbd tooltips). -->
  <UApp>
    <RouterView v-if="isTakeover" />
    <AdminShell v-else />
  </UApp>
</template>
