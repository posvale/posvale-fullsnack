<script setup lang="ts">
// The top-bar zone's `status` component — brand, the table chip, and the status
// chips its props toggle (shift / waiter / clock). Its two nested action slots
// interleave with the chips, so the canvas injects them as `#left` / `#right`
// slots (each a selectable region) rather than this component owning them.
defineProps<{
  showShift: boolean;
  showWaiter: boolean;
  showClock: boolean;
}>();
</script>

<template>
  <div class="s-top">
    <div class="b-brand"><span class="m" /><b>Posvale</b></div>
    <span class="s-chip">Mesa <b>6</b></span>
    <slot name="left" />
    <div class="push" />
    <span v-if="showShift" class="s-chip"><span class="dot" />Turno abierto · <b>14:02</b></span>
    <span v-if="showWaiter" class="s-chip">Camarera <b>Nourya</b></span>
    <span v-if="showClock" class="s-chip"><b>14:02</b></span>
    <slot name="right" />
  </div>
</template>

<style scoped>
.s-top {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 12px 18px;
  background: var(--screen-panel);
  border-bottom: 1px solid var(--line);
}
.b-brand {
  display: flex;
  align-items: center;
  gap: 9px;
}
.b-brand .m {
  width: 11px;
  height: 11px;
  border-radius: 4px;
  background: var(--accent);
  outline: 2px solid var(--accent);
  box-shadow: inset 0 0 0 3px var(--screen-panel);
}
.b-brand b {
  font-size: 17px;
  font-weight: 800;
  letter-spacing: -0.02em;
}
.push {
  flex: 1;
}
.s-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 10px;
  border-radius: 999px;
  background: var(--panel-2);
  border: 1px solid var(--line);
  font-size: 12.5px;
  color: var(--muted);
  white-space: nowrap;
}
.s-chip b {
  color: var(--ink);
  font-weight: 700;
}
.s-chip .dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--accent);
}
</style>
