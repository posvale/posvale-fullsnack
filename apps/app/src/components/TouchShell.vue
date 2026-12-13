<script setup lang="ts">
// The bespoke frontoffice chrome — full-bleed touch shell shared by the Sala and
// venta screens. Deliberately NOT the backoffice AdminShell (sidebar/topbar admin
// chrome): the touch app has entirely different chrome. Topbar carries the brand
// (or a route-supplied `lead`, e.g. the "‹ Sala · Mesa 6" back nav), status chips,
// and the theme toggle; the default slot is the screen; the toast renders once here.
import { useTheme } from "../lib/theme";
import { useToast } from "../lib/toast";

const { toggle } = useTheme();
const { message, icon } = useToast();
</script>

<template>
  <div class="shell">
    <header class="topbar">
      <slot name="lead">
        <div class="brand">
          <span class="mark" aria-hidden="true"></span>
          <span class="brand-name">Posvale</span>
          <span class="brand-sub">TPV · Servicio</span>
        </div>
      </slot>
      <!-- Selling-mode doors (ticket 07): Venta directa + Ventas abiertas, next to
           the brand so they're reachable from every screen. -->
      <div class="nav">
        <slot name="nav" />
      </div>
      <div class="spacer"></div>
      <div class="chips">
        <slot name="chips" />
      </div>
      <button class="icon-btn" type="button" aria-label="Cambiar tema" @click="toggle">
        ◐
      </button>
    </header>

    <main class="stage">
      <slot />
    </main>

    <transition name="toast">
      <div v-if="message" class="toast" role="status">
        <span v-if="icon" class="toast-icon" aria-hidden="true">{{ icon }}</span>
        <span>{{ message }}</span>
      </div>
    </transition>
  </div>
</template>

<style scoped>
.shell {
  height: 100dvh;
  display: grid;
  grid-template-rows: auto 1fr;
  max-width: 1400px;
  margin: 0 auto;
}

.topbar {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 12px 16px;
  background: var(--panel);
  border-bottom: 1px solid var(--line);
}

.brand {
  display: flex;
  align-items: center;
  gap: 10px;
}
.mark {
  width: 26px;
  height: 26px;
  border-radius: 8px;
  background: var(--accent);
  box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--accent-ink) 55%, transparent);
}
.brand-name {
  font-size: 19px;
  font-weight: 800;
  letter-spacing: -0.01em;
}
.brand-sub {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  color: var(--faint);
}

.nav {
  display: flex;
  align-items: center;
  gap: 8px;
}
.nav:empty {
  display: none;
}
.spacer {
  flex: 1;
}

.chips {
  display: flex;
  align-items: center;
  gap: 8px;
}

.icon-btn {
  width: 38px;
  height: 38px;
  border-radius: 999px;
  border: 1px solid var(--line-strong);
  background: var(--panel-2);
  color: var(--muted);
  font-size: 17px;
  cursor: pointer;
  display: grid;
  place-items: center;
}
.icon-btn:active {
  transform: scale(0.96);
}

.stage {
  min-height: 0;
  overflow: hidden;
}

.toast {
  position: fixed;
  left: 50%;
  bottom: 26px;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 11px 18px;
  border-radius: 999px;
  background: var(--ink);
  color: var(--bg);
  font-size: 14px;
  font-weight: 600;
  box-shadow: var(--shadow);
  z-index: 60;
}
.toast-icon {
  font-size: 15px;
}
.toast-enter-active,
.toast-leave-active {
  transition:
    opacity 0.18s ease,
    transform 0.18s ease;
}
.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translate(-50%, 8px);
}
</style>
