// Shared shell state + global shortcuts, ported from the dashboard-vue template's
// `composables/useDashboard.ts`. `createSharedComposable` makes every caller see
// the ONE notifications-open ref, so the footer bell and the slideover agree.
//
// Shortcuts are remapped to Posvale routes (the template's g-h/g-i/g-c/g-s):
//   g-p → Productos   g-s → Sala   g-t → Tarifas   g-c → Colecciones
//   n   → toggle the notifications slideover
// ⌘K (open search) is owned by `UDashboardSearch` itself (its `shortcut` prop).
import { ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { createSharedComposable } from "@vueuse/core";

export const useDashboard = createSharedComposable(() => {
  const route = useRoute();
  const router = useRouter();
  const isNotificationsSlideoverOpen = ref(false);
  // The catalog copilot's docked chat (ticket 05). Shared so the ⌘K palette
  // action, the ⌘J shortcut, and the panel all agree on one open ref. Unlike the
  // notifications slideover it is NOT closed on navigation — the copilot stays
  // available while the manager moves between screens.
  const isCopilotOpen = ref(false);

  defineShortcuts({
    "g-p": () => router.push("/productos"),
    "g-s": () => router.push("/sala"),
    "g-t": () => router.push("/tarifas"),
    "g-c": () => router.push("/colecciones"),
    n: () => (isNotificationsSlideoverOpen.value = !isNotificationsSlideoverOpen.value),
    meta_j: () => (isCopilotOpen.value = !isCopilotOpen.value),
  });

  // Close the slideover on navigation, matching the template.
  watch(
    () => route.fullPath,
    () => {
      isNotificationsSlideoverOpen.value = false;
    },
  );

  return { isNotificationsSlideoverOpen, isCopilotOpen };
});
