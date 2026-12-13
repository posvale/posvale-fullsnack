<script setup lang="ts">
// The backoffice chrome, standing on Nuxt UI's Layout-family `USidebar` for the
// sidebar while keeping the `UDashboard*` panels for the screens — the HYBRID the
// wayfinder map (#37) settled: Layout has no resizable multi-panel primitive, so
// `CrudScreen`'s master/detail stays on `UDashboardPanel`, but the sidebar chrome
// moves to `USidebar`, whose native `collapsible="icon"` + `rail` give the
// 16rem↔4rem snap that the old `UDashboardSidebar` only faked with ~150 lines of
// bespoke edge-drag code (all now deleted; see the retired-code list on #40).
//
// Composition — how the two families coexist without `UDashboardGroup`:
//   • The wrapper `<div class="fixed inset-0 flex overflow-hidden">` is verbatim the
//     Group's own theme base, so the panels lay out identically. The only thing the
//     Group added beyond that div was a provide/inject context the panels read — so
//     we PROVIDE an equivalent ourselves (see `provideDashboardContext` below),
//     wired to `USidebar`'s one open ref. That restores the navbar's mobile
//     hamburger, `CrudScreen`'s resizable-panel persistence, and the ⌘K search
//     button with ZERO per-screen changes (every panel injects with a safe
//     fallback, so a real context just lights them up).
//   • The sidebar's collapse/expand and interactive rail edge are native to
//     `USidebar` (`--sidebar-width` / `--sidebar-width-icon`); mobile (below lg) is
//     its native `mode="slideover"`. No custom widths, no edge-drag handlers.
import { computed, ref, watch } from "vue";
import { useLocalStorage, useMediaQuery } from "@vueuse/core";
import type { NavigationMenuItem } from "@nuxt/ui";
// The same provide/inject pair `UDashboardGroup` uses (exported via the package's
// `./utils/*` map), so the panels see a real context standing in for the Group.
import { provideDashboardContext, type DashboardContext } from "@nuxt/ui/utils/dashboard";
import { NAV, type NavGroup, type NavItem } from "../lib/nav";
import RestaurantMenu from "./RestaurantMenu.vue";
import UserMenu from "./UserMenu.vue";
import NotificationsSlideover from "./NotificationsSlideover.vue";
import CopilotPanel from "../modules/copilot/presentation/CopilotPanel.vue";
import { useDashboard } from "./useDashboard";

// Notifications now live inside the footer UserMenu (the standalone bell was
// dropped in the sidebar restyle); this ref is still opened from ⌘K → «Acciones».
// The copilot's docked chat is opened from ⌘K → «Copiloto» or ⌘J (ticket 05).
const { isNotificationsSlideoverOpen, isCopilotOpen } = useDashboard();

// One ref drives USidebar's `v-model:open`, but that model means two different
// things: on desktop it's expanded (true) ↔ icon-rail (false); below lg USidebar
// repurposes it as the mobile slideover's open state. USidebar keeps those two
// separate internally, but persistence is ours — and we must persist ONLY the
// desktop-collapse choice, never the transient mobile sheet. So `sidebarOpen` is a
// plain ref seeded from storage, and we write back to storage only while on desktop
// (same 1023px breakpoint USidebar uses), so opening/closing the sheet on a phone
// can't leak in and leave the next desktop load stuck on the rail.
const isMobile = useMediaQuery("(max-width: 1023px)");
const desktopExpanded = useLocalStorage("posvale-sidebar-open", true);
const sidebarOpen = ref(desktopExpanded.value);
watch(sidebarOpen, (open) => {
  if (!isMobile.value) desktopExpanded.value = open;
});
// UDashboardSearch's open state — the sidebar search button + ⌘K both toggle it.
const searchOpen = ref(false);

// Stand in for UDashboardGroup: provide the context the panels/navbar/search read,
// wired to USidebar instead of the Group's internal resize state.
const dashboardContext: DashboardContext = {
  storage: "local",
  storageKey: "posvale-backoffice",
  persistent: true,
  unit: "rem",
  sidebarOpen,
  toggleSidebar: () => {
    sidebarOpen.value = !sidebarOpen.value;
  },
  sidebarCollapsed: computed(() => !sidebarOpen.value),
  collapseSidebar: (collapsed: boolean) => {
    sidebarOpen.value = !collapsed;
  },
  toggleSearch: () => {
    searchOpen.value = !searchOpen.value;
  },
};
provideDashboardContext(dashboardContext);

// One rendered group = a heading + its items, mapped to NavigationMenu items.
// `auto` (schema-generated) screens carry a small "auto" badge; parent items
// (no `to`) recurse into `children`, rendered as a nested collapsible tree.
interface RenderGroup {
  title: string;
  items: NavigationMenuItem[];
}
function toNavItem(item: NavItem): NavigationMenuItem {
  return {
    label: item.label,
    icon: item.icon,
    to: item.to,
    defaultOpen: item.defaultOpen,
    badge: item.auto
      ? { label: "auto", color: "neutral" as const, variant: "subtle" as const, size: "sm" as const }
      : undefined,
    children: item.children?.map(toNavItem),
  };
}
function toRenderGroup(group: NavGroup): RenderGroup {
  return { title: group.title, items: group.items.map(toNavItem) };
}

// Top groups render in the sidebar body; a `placement:'footer'` group (the
// «Sistema» editors) pins to the bottom, above the user menu (map #33, #36).
const mainGroups = computed(() => NAV.filter((g) => g.placement !== "footer").map(toRenderGroup));
const footerGroups = computed(() => NAV.filter((g) => g.placement === "footer").map(toRenderGroup));

// ⌘K command palette — every sidebar screen (the footer «Sistema» editors ride
// along via NAV), plus the one unified «Ajustes» takeover, so they all stay
// keyboard-reachable.
const searchGroups = computed(() => [
  ...NAV.map((group) => ({
    id: group.title,
    label: group.title,
    items: group.items.map((item) => ({ label: item.label, icon: item.icon, to: item.to })),
  })),
  {
    id: "ajustes",
    label: "Ajustes",
    items: [{ label: "Ajustes", icon: "i-lucide-settings", to: "/ajustes" }],
  },
  {
    id: "acciones",
    label: "Acciones",
    items: [
      { label: "Nuevo producto", icon: "i-lucide-plus", to: "/productos/nuevo" },
      {
        label: "Copiloto de catálogo",
        icon: "i-lucide-sparkles",
        kbds: ["meta", "J"],
        onSelect: () => {
          isCopilotOpen.value = true;
        },
      },
      {
        label: "Ver notificaciones",
        icon: "i-lucide-bell",
        onSelect: () => {
          isNotificationsSlideoverOpen.value = true;
        },
      },
    ],
  },
]);
</script>

<template>
  <!-- Verbatim UDashboardGroup theme base, minus the component (and its context,
       which we provide in <script>). USidebar + the content are siblings in this
       flex row; USidebar's in-flow gap spacer reserves its width and pushes the
       content, collapsing 16rem↔4rem natively. `variant="inset"` floats the
       sidebar as a card, so the shell root carries the muted page background and
       the content sits in a matching rounded inset card (see <main>). -->
  <div class="shell-root fixed inset-0 flex overflow-hidden">
    <USidebar
      v-model:open="sidebarOpen"
      collapsible="icon"
      rail
      variant="inset"
      mode="slideover"
      :ui="{
        container: 'h-full',
        inner: 'bg-transparent divide-transparent',
        header: 'p-2',
        body: 'p-2 gap-1',
        footer: 'p-2',
      }"
    >
      <template #header="{ state }">
        <RestaurantMenu :collapsed="state === 'collapsed'" />
      </template>

      <template #default="{ state }">
        <UDashboardSearchButton
          :collapsed="state === 'collapsed'"
          label="Buscar…"
          class="mb-1"
          :class="state === 'collapsed' ? 'justify-center' : ''"
        />

        <template v-for="group in mainGroups" :key="`${group.title}-${state}`">
          <p v-if="state !== 'collapsed'" class="nav-group">{{ group.title }}</p>
          <UNavigationMenu
            orientation="vertical"
            :collapsed="state === 'collapsed'"
            :items="group.items"
            :tooltip="state === 'collapsed'"
            :ui="{ link: state === 'collapsed' ? 'justify-center p-1.5 overflow-hidden' : 'p-1.5 overflow-hidden' }"
            popover
          />
        </template>

        <!-- Footer-pinned groups (the «Sistema» editors): `mt-auto` pushes them to
             the bottom of the sidebar body, above the user-menu footer slot. -->
        <div v-if="footerGroups.length" class="mt-auto flex flex-col gap-1">
          <template v-for="group in footerGroups" :key="`${group.title}-${state}`">
            <p v-if="state !== 'collapsed'" class="nav-group">{{ group.title }}</p>
            <UNavigationMenu
              orientation="vertical"
              :collapsed="state === 'collapsed'"
              :items="group.items"
              :tooltip="state === 'collapsed'"
              :ui="{ link: state === 'collapsed' ? 'justify-center p-1.5 overflow-hidden' : 'p-1.5 overflow-hidden' }"
              popover
            />
          </template>
        </div>
      </template>

      <template #footer="{ state }">
        <UserMenu :collapsed="state === 'collapsed'" />
      </template>
    </USidebar>

    <!-- Inset content card: the screens float on the muted shell background,
         mirroring the inset sidebar. `overflow-hidden` clips the panel's own
         header/body to the rounded corners; the sidebar's inset padding supplies
         the left gap, so we only need top/bottom/right margin here. -->
    <main class="relative flex min-w-0 flex-1 overflow-hidden my-2 me-2 rounded-xl bg-default ring ring-default">
      <RouterView />
    </main>

    <UDashboardSearch
      v-model:open="searchOpen"
      :groups="searchGroups"
      :color-mode="false"
      placeholder="Buscar pantallas y acciones…"
    />
    <NotificationsSlideover />
    <CopilotPanel />
  </div>
</template>

<style scoped>
/* Uppercase group heading above each nav section (template look). */
.nav-group {
  font-size: 0.66rem;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--ui-text-dimmed);
  padding: 0.6rem 0.55rem 0.25rem;
}

.nav-group:first-child {
  padding-top: 0.25rem;
}

/* Linear-style surface hierarchy — the surround behind the inset sidebar is the
 * DARKEST tone and the content card (`bg-default`) one step lighter: "darker
 * sidebar, lighter main". Light already reads that way (neutral-50 surround <
 * white card). Our DARK palette, though, maps `bg-muted` (neutral-800) LIGHTER
 * than `bg-default` (neutral-900) — which would invert it — so in dark we drop the
 * surround to neutral-950, one step below the neutral-900 content card. The
 * sidebar's inner is transparent (see `:ui`), so it reads as this surround. Keyed
 * like the reskin (assets/nuxt-ui.css §A): [data-theme] for the explicit toggle +
 * prefers-color-scheme for the OS-default state. */
.shell-root {
  background: var(--ui-bg-muted);
}
:root[data-theme="dark"] .shell-root {
  background: var(--ui-color-neutral-950);
}
@media (prefers-color-scheme: dark) {
  :root:not([data-theme]) .shell-root {
    background: var(--ui-color-neutral-950);
  }
}
</style>
