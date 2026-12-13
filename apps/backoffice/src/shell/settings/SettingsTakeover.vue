<script setup lang="ts">
// The shared settings takeover chrome (wayfinder #29). A full-page surface that
// REPLACES the sidebar shell — mounted outside AdminShell by App.vue on routes
// flagged `meta.takeover` (so there is no sidebar behind it). Both settings
// surfaces (system #30, user #31) wrap their body in this: a top bar with
// "Volver a la app" + a breadcrumb, then a scrollable body slot.
import { useRouter } from "vue-router";

defineProps<{ crumb?: string }>();
const router = useRouter();

// "Volver a la app" returns to wherever we came from. If history has a non-
// settings back entry, go back (preserves scroll/screen state); on a cold
// deep-link into settings there is none, so fall back to the app's home.
function volver() {
  const back = (router.options.history.state as { back?: unknown } | null)?.back;
  if (typeof back === "string" && !back.includes("/ajustes/")) router.back();
  else router.push("/productos");
}
</script>

<template>
  <div class="takeover">
    <header class="tk-top">
      <button type="button" class="tk-back" @click="volver">
        <UIcon name="i-lucide-chevron-left" class="tk-back-ic" />
        Volver a la app
      </button>
      <span v-if="crumb" class="tk-crumb">{{ crumb }}</span>
      <div class="tk-spacer" />
      <slot name="top-actions" />
    </header>
    <div class="tk-body">
      <slot />
    </div>
  </div>
</template>

<style scoped>
.takeover {
  height: 100dvh;
  display: flex;
  flex-direction: column;
  background: var(--ui-bg);
  color: var(--ui-text);
}
.tk-top {
  flex: none;
  height: 52px;
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 0 16px;
  border-bottom: 1px solid var(--ui-border);
}
.tk-back {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font: inherit;
  font-size: 13px;
  font-weight: 500;
  color: var(--ui-text-muted);
  background: none;
  border: none;
  cursor: pointer;
  padding: 6px 9px;
  border-radius: 7px;
}
.tk-back:hover {
  background: var(--ui-bg-elevated);
  color: var(--ui-text-highlighted);
}
.tk-back-ic {
  width: 16px;
  height: 16px;
}
.tk-crumb {
  font-size: 14px;
  font-weight: 600;
  color: var(--ui-text-highlighted);
}
.tk-spacer {
  flex: 1;
}
.tk-body {
  flex: 1;
  min-height: 0;
  display: flex;
}
</style>
