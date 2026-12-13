<script setup lang="ts">
// The central-area `grid` component — the product tiles. Density (`columns`,
// `tileSize`) and which family it shows are its live props; `mobile` is the
// reflowed 2-column grid (small tiles, first six). The tiles are representative
// canvas chrome (sample-data), not the real menu.
import type { SampleProduct } from "./sample-data";

const props = defineProps<{
  columns: number;
  tileSize: "s" | "m" | "l";
  products: SampleProduct[];
  showPrice: boolean;
  showTax: boolean;
  swatch: string;
  mobile?: boolean;
}>();

const shown = props.mobile ? props.products.slice(0, 6) : props.products;
</script>

<template>
  <div :class="mobile ? 'm-tilewrap' : 's-tiles-wrap'">
    <div
      class="s-tiles"
      :style="{ gridTemplateColumns: `repeat(${mobile ? 2 : columns}, 1fr)` }"
    >
      <div
        v-for="(p, i) in shown"
        :key="i"
        class="tile"
        :class="`sz-${mobile ? 's' : tileSize}`"
      >
        <span class="t-swatch" :style="{ background: swatch }" />
        <div class="t-name">{{ p.name }}</div>
        <div class="t-foot">
          <span v-if="showPrice" class="t-price num">{{ p.price }} €</span>
          <span v-else />
          <span v-if="showTax" class="t-tax">{{ mobile ? `${p.tax}%` : `IVA ${p.tax}%` }}</span>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.s-tiles-wrap {
  padding: 14px;
  overflow: hidden;
  height: 100%;
}
.m-tilewrap {
  flex: 1;
  padding: 12px;
  overflow: hidden;
}
.s-tiles {
  display: grid;
  gap: 11px;
  align-content: start;
}
.tile {
  position: relative;
  text-align: left;
  cursor: pointer;
  background: var(--screen-panel);
  border: 1px solid var(--line);
  border-radius: var(--radius);
  padding: 12px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 10px;
  box-shadow: var(--tap);
}
.tile:hover {
  border-color: var(--line-strong);
}
.tile .t-name {
  font-size: 14px;
  font-weight: 650;
  line-height: 1.25;
  letter-spacing: -0.01em;
}
.tile .t-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.tile .t-price {
  font-size: 14px;
  font-weight: 800;
}
.tile .t-tax {
  font-size: 10.5px;
  color: var(--faint);
}
.tile .t-swatch {
  position: absolute;
  top: 10px;
  right: 10px;
  width: 18px;
  height: 18px;
  border-radius: 6px;
}
.tile.sz-s {
  min-height: 74px;
  padding: 10px;
}
.tile.sz-s .t-name {
  font-size: 12.5px;
}
.tile.sz-l {
  min-height: 128px;
  padding: 15px;
}
.tile.sz-l .t-name {
  font-size: 15.5px;
}
</style>
