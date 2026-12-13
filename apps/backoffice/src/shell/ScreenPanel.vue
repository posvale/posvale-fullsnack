<script setup lang="ts">
// The backoffice's single-pane screen frame — the integration seam decided in
// wayfinder #5. The dashboard-vue template gives the layout NO topbar: every
// page owns its own `UDashboardPanel` + `UDashboardNavbar`. Rather than repeat
// that boilerplate (and the sidebar-collapse toggle) in every screen, single-
// pane screens wrap their body in this thin composite:
//
//   <ScreenPanel title="Productos">
//     <template #actions> …navbar-right controls… </template>
//     <template #toolbar> …filters / sub-nav… </template>   (optional)
//     …body…
//   </ScreenPanel>
//
// `#title` overrides the plain text title with a custom control (e.g. the floor
// designer's zone selector, which used to teleport into the shared topbar —
// now retired, per #5). Auto-CRUD screens use the resizable master/detail
// pattern instead of this; see the map's "reconcile screens" follow-on.
//
// The panel body defaults to a padded, vertically-scrolling column (the
// template default: `p-4 sm:p-6 overflow-y-auto`), which suits list screens.
// Full-bleed screens (the floor designer's canvas) pass `:ui` to flush that
// out — e.g. `:ui="{ body: 'p-0 gap-0 overflow-hidden' }"` — the classes are
// tailwind-merged onto the defaults by UDashboardPanel.
defineProps<{
  title?: string;
  /** Forwarded to UDashboardPanel to override its slot classes (e.g. body). */
  ui?: { root?: string; body?: string; handle?: string };
}>();
defineSlots<{
  default(): unknown;
  /** Replaces the plain-text navbar title with a custom control. */
  title?(): unknown;
  /** Controls rendered at the navbar's right edge. */
  actions?(): unknown;
  /** Optional secondary bar under the navbar (filters, sub-nav). */
  toolbar?(): unknown;
}>();
</script>

<template>
  <UDashboardPanel :ui="ui">
    <template #header>
      <UDashboardNavbar :title="title">
        <template v-if="$slots.title" #title>
          <slot name="title" />
        </template>
        <template v-if="$slots.actions" #right>
          <slot name="actions" />
        </template>
      </UDashboardNavbar>

      <UDashboardToolbar v-if="$slots.toolbar">
        <slot name="toolbar" />
      </UDashboardToolbar>
    </template>

    <template #body>
      <slot />
    </template>
  </UDashboardPanel>
</template>
