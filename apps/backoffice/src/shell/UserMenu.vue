<script setup lang="ts">
// Sidebar-footer user menu — ported from the dashboard-vue template (wayfinder
// #7), now the sole footer control: the standalone notifications bell was folded
// in here so the footer is just this dropdown, matching
// the USidebar example. Contents: user header + «Ajustes de usuario» (#31) +
// Apariencia (Claro/Oscuro) + Notificaciones + Cerrar sesión (stub).
//
// Apariencia (dark-mode) lives back in this dropdown as a Light/Dark submenu
// (re-surfacing what had moved into «Ajustes
// de usuario»). It drives the SAME `useAppearance` control, so the two stay in
// lockstep. Styling follows the USidebar example idiom (full-width ghost trigger,
// single-line label, avatar `#leading`, trailing `chevrons-up-down`).
//
// «Ajustes» is the sole entry to the unified settings takeover (map #33, #36) —
// the two split «Ajustes del sistema»/«Ajustes de usuario» surfaces merged into
// one, entered from here.
import { computed } from "vue";
import type { DropdownMenuItem } from "@nuxt/ui";
import { useRouter } from "vue-router";
import { sessionUser } from "./mock/session";
import { useDashboard } from "./useDashboard";
import { useAppearance } from "./useAppearance";
import { notifications } from "./mock/notifications";

const props = defineProps<{ collapsed?: boolean }>();
const router = useRouter();
const { isNotificationsSlideoverOpen } = useDashboard();
const { appearance } = useAppearance();

// Notifications live entirely in this menu now (no standalone bell): an unread
// dot on the avatar + a menu entry (with count) that opens the slideover.
const unreadCount = computed(() => notifications.value.filter((n) => n.unread).length);
const hasUnread = computed(() => unreadCount.value > 0);

const items = computed<DropdownMenuItem[][]>(() => [
  [{ label: sessionUser.name, avatar: { text: sessionUser.initials }, type: "label" }],
  [
    {
      label: "Ajustes",
      icon: "i-lucide-settings",
      onSelect() {
        router.push("/ajustes");
      },
    },
    {
      label: "Apariencia",
      icon: "i-lucide-sun-moon",
      children: [
        {
          label: "Claro",
          icon: "i-lucide-sun",
          type: "checkbox",
          checked: appearance.value === "light",
          onUpdateChecked(checked: boolean) {
            if (checked) appearance.value = "light";
          },
          onSelect(e: Event) {
            e.preventDefault();
          },
        },
        {
          label: "Oscuro",
          icon: "i-lucide-moon",
          type: "checkbox",
          checked: appearance.value === "dark",
          onUpdateChecked(checked: boolean) {
            if (checked) appearance.value = "dark";
          },
          onSelect(e: Event) {
            e.preventDefault();
          },
        },
      ],
    },
    {
      label: hasUnread.value ? `Notificaciones (${unreadCount.value})` : "Notificaciones",
      icon: "i-lucide-bell",
      kbds: ["n"],
      onSelect() {
        isNotificationsSlideoverOpen.value = true;
      },
    },
  ],
  [
    {
      label: "Cerrar sesión",
      icon: "i-lucide-log-out",
      color: "error",
      onSelect() {
        useToast().add({ title: "Sesión cerrada", description: "Stub — sin backend.", color: "neutral" });
      },
    },
  ],
]);
</script>

<template>
  <UDropdownMenu
    :items="items"
    :content="{ align: 'start', collisionPadding: 12, side: props.collapsed ? 'right' : 'top' }"
    :ui="{ content: 'w-(--reka-dropdown-menu-trigger-width) min-w-56' }"
  >
    <UButton
      color="neutral"
      variant="ghost"
      :block="!props.collapsed"
      :square="props.collapsed"
      :label="props.collapsed ? undefined : sessionUser.name"
      :trailing-icon="props.collapsed ? undefined : 'i-lucide-chevrons-up-down'"
      :aria-label="sessionUser.name"
      class="data-[state=open]:bg-elevated overflow-hidden"
      :ui="{ trailingIcon: 'text-dimmed ms-auto' }"
    >
      <template #leading>
        <UChip :show="hasUnread" color="error" inset size="sm">
          <UAvatar :text="sessionUser.initials" size="sm" />
        </UChip>
      </template>
    </UButton>
  </UDropdownMenu>
</template>
