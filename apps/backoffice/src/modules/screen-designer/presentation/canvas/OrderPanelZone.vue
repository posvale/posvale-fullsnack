<script setup lang="ts">
// The order-panel `ticket` component — the open ticket, the totals block its props
// toggle, and the fixed Cobrar CTA (accent-tinted, not an action). Its two nested
// action slots — ticket/line ops and payment ops — sit between the lines and the
// footer, so the canvas injects them as `#line-actions` / `#pay-actions` regions.
// A flex column so the line-actions slot steals space from the ticket, as in the
// proto. Lines and totals are representative canvas chrome (sample-data).
import { ORDER, TOTALS } from "./sample-data";

defineProps<{
  showTotals: boolean;
  showTaxBreakdown: boolean;
  bigCobrar: boolean;
}>();
</script>

<template>
  <div class="s-order">
    <div class="s-order-head"><b>Mesa 6</b><span>Ronda 1</span></div>
    <div class="s-lines">
      <div v-for="(l, i) in ORDER" :key="i" class="oline">
        <span class="oq num">{{ l.qty }}×</span>
        <div>
          <div class="on">{{ l.name }}</div>
          <div v-if="l.mods" class="om">{{ l.mods }}</div>
        </div>
        <span class="ot num">{{ l.total }} €</span>
      </div>
    </div>

    <slot name="line-actions" />

    <div class="s-order-foot">
      <div v-if="showTotals" class="s-tot">
        <template v-if="showTaxBreakdown">
          <div class="trow"><span>Base imponible</span><span class="num">{{ TOTALS.base }}</span></div>
          <div class="trow"><span>IVA 10%</span><span class="num">{{ TOTALS.vat10 }}</span></div>
          <div class="trow"><span>IVA 21%</span><span class="num">{{ TOTALS.vat21 }}</span></div>
        </template>
        <div class="trow grand"><span>Total</span><b class="num">{{ TOTALS.grand }}</b></div>
      </div>

      <slot name="pay-actions" />

      <button class="btn-cobrar" :class="{ small: !bigCobrar }">
        <span>Cobrar</span><span class="amt num">{{ TOTALS.grand }}</span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.s-order {
  background: var(--screen-panel);
  border-left: 1px solid var(--line);
  display: flex;
  flex-direction: column;
  min-height: 0;
  height: 100%;
}
.s-order-head {
  padding: 13px 15px;
  border-bottom: 1px solid var(--line);
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex: none;
}
.s-order-head b {
  font-size: 16px;
  font-weight: 800;
}
.s-order-head span {
  font-size: 12px;
  color: var(--muted);
}
.s-lines {
  padding: 8px 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  overflow: hidden;
  flex: 1 1 auto;
  min-height: 0;
}
.oline {
  display: grid;
  grid-template-columns: 30px 1fr auto;
  gap: 9px;
  align-items: start;
}
.oline .oq {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 28px;
  height: 26px;
  border-radius: 7px;
  background: var(--accent-soft);
  color: var(--accent);
  font-weight: 800;
  font-size: 13px;
}
.oline .on {
  font-size: 13.5px;
  font-weight: 600;
  line-height: 1.25;
}
.oline .om {
  font-size: 11.5px;
  color: var(--muted);
  margin-top: 2px;
}
.oline .ot {
  font-weight: 800;
  font-size: 13.5px;
}
.s-order-foot {
  border-top: 1px solid var(--line);
  padding: 13px 15px;
  display: flex;
  flex-direction: column;
  gap: 11px;
  flex: none;
}
.s-tot .trow {
  display: flex;
  justify-content: space-between;
  font-size: 12.5px;
  color: var(--muted);
}
.s-tot .trow.grand {
  margin-top: 4px;
  padding-top: 8px;
  border-top: 1px dashed var(--line-strong);
}
.s-tot .trow.grand span {
  font-size: 14px;
  color: var(--ink);
  font-weight: 700;
}
.s-tot .trow.grand b {
  font-size: 22px;
  font-weight: 850;
  letter-spacing: -0.02em;
}
.btn-cobrar {
  background: var(--accent);
  color: var(--accent-ink);
  border: none;
  cursor: pointer;
  border-radius: 12px;
  padding: 15px 16px;
  font-weight: 800;
  font-size: 17px;
  display: flex;
  align-items: center;
  gap: 10px;
  box-shadow: 0 10px 22px -12px color-mix(in srgb, var(--accent) 80%, transparent);
}
.btn-cobrar.small {
  padding: 11px 16px;
  font-size: 15px;
}
.btn-cobrar .amt {
  margin-left: auto;
}
</style>
