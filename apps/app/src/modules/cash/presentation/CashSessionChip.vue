<script setup lang="ts">
// The cash-session status chip in the shell topbar (ticket 08 §9) — joins T1's
// business-day chip + operator strip. Green when a drawer is open (shows the
// expected cash unless the venue runs a blind count), red when closed (selling is
// blocked). Tapping it opens the caja menu — the hub for movements, no-sale drawer
// and the Z. Available on every screen, so cash control is one tap from Sala or a
// mesa.
import { euro } from "../../../lib/money";
import { useCashSession } from "./view-models/useCashSession";

const { isOpen, expectedCents, blindCount, openMenu } = useCashSession();
</script>

<template>
  <button
    class="cash-chip"
    :class="{ open: isOpen }"
    type="button"
    title="Caja"
    @click="openMenu"
  >
    <span class="dot"></span>
    <span class="lbl">Caja</span>
    <b v-if="isOpen && !blindCount" class="num">{{ euro(expectedCents) }}</b>
    <b v-else-if="isOpen" class="num">Abierta</b>
    <b v-else class="num shut">Cerrada</b>
  </button>
</template>

<style scoped>
.cash-chip {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 6px 11px;
  border-radius: 999px;
  background: var(--panel-2);
  border: 1px solid var(--line);
  font-size: 13px;
  color: var(--muted);
  white-space: nowrap;
  cursor: pointer;
}
.cash-chip:hover {
  border-color: var(--line-strong);
}
.cash-chip:active {
  transform: scale(0.985);
}
.dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--danger);
}
.cash-chip.open .dot {
  background: var(--accent);
}
.num {
  color: var(--ink);
  font-weight: 700;
}
.num.shut {
  color: var(--danger);
}
</style>
