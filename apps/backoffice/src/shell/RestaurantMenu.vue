<script setup lang="ts">
// Sidebar-header restaurant menu — the ex-`LocalSwitcher`, re-cast for mono-local
// (wayfinder #28). Keep the dropdown on the restaurant name, retire the
// locale-switching meaning, and grow the menu with more options over time. The
// «Ajustes del sistema» entry retired with the boundary move (map #33, #36): all
// config now lives in the user-menu settings takeover, so this holds a single
// disabled «Multilocal — pronto» hint — the placeholder for future locale
// switching (real multi-local backend is out of scope this effort).
//
// Styling follows the Nuxt UI USidebar example idiom: a full-width ghost trigger
// with the avatar as `#leading`, a single-line label, and a trailing
// `chevrons-up-down`, highlighting via `data-[state=open]:bg-elevated`. Collapsed
// (icon rail) it shrinks to the square avatar-only button.
import type { DropdownMenuItem } from "@nuxt/ui";
import { restaurant } from "./mock/restaurant";

const props = defineProps<{ collapsed?: boolean }>();

const items: DropdownMenuItem[][] = [
  [
    {
      label: "Multilocal — pronto",
      icon: "i-lucide-store",
      disabled: true,
    },
  ],
];
</script>

<template>
  <UDropdownMenu
    :items="items"
    :content="{ align: 'start', collisionPadding: 12, side: props.collapsed ? 'right' : 'bottom' }"
    :ui="{ content: 'w-(--reka-dropdown-menu-trigger-width) min-w-56' }"
  >
    <UButton
      color="neutral"
      variant="ghost"
      :block="!props.collapsed"
      :square="props.collapsed"
      :label="props.collapsed ? undefined : restaurant.name"
      :trailing-icon="props.collapsed ? undefined : 'i-lucide-chevrons-up-down'"
      :aria-label="restaurant.name"
      class="data-[state=open]:bg-elevated overflow-hidden"
      :ui="{ trailingIcon: 'text-dimmed ms-auto' }"
    >
      <template #leading>
        <UAvatar :text="restaurant.initials" size="sm" :ui="{ root: 'rounded-md' }" />
      </template>
    </UButton>
  </UDropdownMenu>
</template>
