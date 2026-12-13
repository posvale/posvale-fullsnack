<script setup lang="ts">
// The sell screen, populated — the designer's live lienzo. It composes the five
// fixed zones from the layout document into the SumUp device frame and reflows
// desktop ⇄ mobile, verbatim from the validated proto. Horizontal desktop layout
// is a 12-portion grid via flex-grow: side zones take their `span`, the central
// area fills the remainder, and a disabled zone reclaims its space. Every zone /
// slot is a selectable `ZoneRegion`; picking a category or opening the mobile
// sheet is canvas chrome (it repaints, it doesn't select). It renders the reactive
// layout the view-model holds, so a repository write re-renders it with no reload.
// The top bar and order panel (with their nested slots) are their own components
// (TopBarRegion / SellOrderPanel) so desktop and mobile share one definition.
import { computed } from "vue";
import type { Selection } from "../useScreenDesigner";
import {
  GRID,
  type GridProps,
  type RailProps,
  type ScreenLayout,
  type StatusProps,
  type TicketProps,
  type Zone,
  type ZoneKey,
} from "../../domain/model/layout";
import { CATS, SWATCH, TOTALS, gridProducts } from "./sample-data";
import ZoneRegion from "./ZoneRegion.vue";
import TopBarRegion from "./TopBarRegion.vue";
import CategoryRailZone from "./CategoryRailZone.vue";
import ProductGridZone from "./ProductGridZone.vue";
import SellOrderPanel from "./SellOrderPanel.vue";
import ActionSlotButtons from "./ActionSlotButtons.vue";

const props = defineProps<{
  layout: ScreenLayout;
  device: "desktop" | "mobile";
  activeCat: string;
  mobileSheet: boolean;
  selection: Selection;
}>();
const emit = defineEmits<{
  select: [sel: Exclude<Selection, null>];
  setCat: [id: string];
  toggleSheet: [];
}>();

// ----- zone / slot getters -----
function zk(key: ZoneKey): Zone | undefined {
  return props.layout.zones.find((z) => z.key === key);
}
function slotByKey(zone: Zone | undefined, key: string) {
  return zone?.slots.find((s) => s.key === key);
}
const topbar = computed(() => zk("top_bar"));
const rail = computed(() => zk("category_rail"));
const center = computed(() => zk("central_area"));
const order = computed(() => zk("order_panel"));
const footer = computed(() => zk("actions_footer"));

const statusProps = computed(() => (topbar.value?.props ?? {}) as StatusProps);
const railProps = computed(() => (rail.value?.props ?? {}) as RailProps);
const gridProps = computed(() => (center.value?.props ?? {}) as GridProps);
const ticketProps = computed(() => (order.value?.props ?? {}) as TicketProps);

const topLeft = computed(() => slotByKey(topbar.value, "top_bar_left"));
const topRight = computed(() => slotByKey(topbar.value, "top_bar_right"));
const orderTicket = computed(() => slotByKey(order.value, "order_ticket"));
const orderPay = computed(() => slotByKey(order.value, "order_pay"));
const footerSlot = computed(() => slotByKey(footer.value, "footer"));

// ----- 12-grid composition math (proto-fixed) -----
const railLeft = computed(() => !!rail.value?.enabled && railProps.value.position === "lateral");
const railTop = computed(() => !!rail.value?.enabled && railProps.value.position === "top_tabs");
const railSpan = computed(() => (railLeft.value ? rail.value?.span ?? 0 : 0));
const orderSpan = computed(() => (order.value?.enabled ? order.value?.span ?? 0 : 0));
const centerSpan = computed(() => Math.max(3, GRID - railSpan.value - orderSpan.value));
const leftFlex = computed(() => Math.max(3, GRID - orderSpan.value));

const products = computed(() => gridProducts(gridProps.value.family, props.activeCat));
const swatch = computed(() => SWATCH[props.activeCat] ?? "#C6863C");

// ----- selection helpers -----
function selZone(key: ZoneKey): boolean {
  return props.selection?.kind === "zone" && props.selection.zoneKey === key;
}
function flex(span: number): Record<string, string> {
  return { flex: `${span} ${span} 0`, minWidth: "0" };
}
</script>

<template>
  <!-- ============ DESKTOP ============ -->
  <div v-if="device === 'desktop'" class="device desktop">
    <div class="screen d-desktop">
      <TopBarRegion
        v-if="topbar?.enabled"
        :status="statusProps"
        :top-left="topLeft"
        :top-right="topRight"
        :selection="selection"
        @select="emit('select', $event)"
      />

      <!-- body: [ left column ][ order column ] -->
      <div class="s-body2">
        <div class="s-leftcol" :style="flex(leftFlex)">
          <div class="s-upper" :class="{ col: railTop }">
            <!-- rail as top tabs (stacked above centre) -->
            <template v-if="railTop">
              <ZoneRegion
                label="Rail → tabs (fila)"
                :selected="selZone('category_rail')"
                @select="emit('select', { kind: 'zone', zoneKey: 'category_rail' })"
              >
                <CategoryRailZone
                  mode="tabs"
                  :show-counts="railProps.showCounts"
                  :cats="CATS"
                  :active-cat="activeCat"
                  @set-cat="emit('setCat', $event)"
                />
              </ZoneRegion>
              <ZoneRegion
                v-if="center?.enabled"
                label="Área central · auto"
                :selected="selZone('central_area')"
                :style="{ flex: '1', minHeight: '0' }"
                @select="emit('select', { kind: 'zone', zoneKey: 'central_area' })"
              >
                <ProductGridZone
                  :columns="gridProps.columns"
                  :tile-size="gridProps.tileSize"
                  :products="products"
                  :show-price="gridProps.showPrice"
                  :show-tax="gridProps.showTax"
                  :swatch="swatch"
                />
              </ZoneRegion>
            </template>
            <!-- rail lateral + centre as a 12-grid row -->
            <template v-else>
              <ZoneRegion
                v-if="railLeft"
                :label="`Rail · ${railSpan}/${GRID}`"
                :selected="selZone('category_rail')"
                :style="flex(railSpan)"
                @select="emit('select', { kind: 'zone', zoneKey: 'category_rail' })"
              >
                <CategoryRailZone
                  mode="lateral"
                  :show-counts="railProps.showCounts"
                  :cats="CATS"
                  :active-cat="activeCat"
                  @set-cat="emit('setCat', $event)"
                />
              </ZoneRegion>
              <ZoneRegion
                v-if="center?.enabled"
                :label="`Área central · auto ${centerSpan}/${GRID}`"
                :selected="selZone('central_area')"
                :style="flex(centerSpan)"
                @select="emit('select', { kind: 'zone', zoneKey: 'central_area' })"
              >
                <ProductGridZone
                  :columns="gridProps.columns"
                  :tile-size="gridProps.tileSize"
                  :products="products"
                  :show-price="gridProps.showPrice"
                  :show-tax="gridProps.showTax"
                  :swatch="swatch"
                />
              </ZoneRegion>
            </template>
          </div>

          <!-- footer: under rail + centre only -->
          <ZoneRegion
            v-if="footer?.enabled"
            label="Footer de acciones"
            :selected="selZone('actions_footer')"
            @select="emit('select', { kind: 'zone', zoneKey: 'actions_footer' })"
          >
            <div class="s-footer">
              <ActionSlotButtons
                v-if="footerSlot"
                :purpose="footerSlot.purpose"
                :actions="footerSlot.actions"
                variant="grid"
                :columns="footerSlot.columns"
              />
            </div>
          </ZoneRegion>
        </div>

        <!-- order column: full height on the right -->
        <ZoneRegion
          v-if="order?.enabled"
          :label="`Panel de pedido · ${orderSpan}/${GRID}`"
          :selected="selZone('order_panel')"
          :style="flex(orderSpan)"
          @select="emit('select', { kind: 'zone', zoneKey: 'order_panel' })"
        >
          <SellOrderPanel
            :ticket="ticketProps"
            :order-ticket="orderTicket"
            :order-pay="orderPay"
            :selection="selection"
            @select="emit('select', $event)"
          />
        </ZoneRegion>
      </div>
    </div>
  </div>

  <!-- ============ MOBILE (responsive reflow) ============ -->
  <div v-else class="device mobile">
    <div class="notch" />
    <div class="screen d-mobile">
      <!-- top bar (unchanged) -->
      <TopBarRegion
        v-if="topbar?.enabled"
        :status="statusProps"
        :top-left="topLeft"
        :top-right="topRight"
        :selection="selection"
        @select="emit('select', $event)"
      />

      <!-- rail → top tabs -->
      <ZoneRegion
        v-if="rail?.enabled"
        label="Rail → tabs"
        :selected="selZone('category_rail')"
        @select="emit('select', { kind: 'zone', zoneKey: 'category_rail' })"
      >
        <CategoryRailZone
          mode="mobile"
          :show-counts="railProps.showCounts"
          :cats="CATS"
          :active-cat="activeCat"
          @set-cat="emit('setCat', $event)"
        />
      </ZoneRegion>

      <!-- grid → 2-col -->
      <div class="m-gridwrap">
        <ZoneRegion
          v-if="center?.enabled"
          label="Grid · 2 col (auto)"
          :selected="selZone('central_area')"
          :style="{ display: 'flex', flexDirection: 'column', flex: '1', minHeight: '0' }"
          @select="emit('select', { kind: 'zone', zoneKey: 'central_area' })"
        >
          <ProductGridZone
            mobile
            :columns="2"
            :tile-size="gridProps.tileSize"
            :products="products"
            :show-price="gridProps.showPrice"
            :show-tax="gridProps.showTax"
            :swatch="swatch"
          />
        </ZoneRegion>
      </div>

      <!-- order → bottom bar (+ optional sheet) -->
      <template v-if="order?.enabled">
        <ZoneRegion
          v-if="mobileSheet"
          label="Panel de pedido (hoja)"
          :selected="selZone('order_panel')"
          @select="emit('select', { kind: 'zone', zoneKey: 'order_panel' })"
        >
          <SellOrderPanel
            :ticket="ticketProps"
            :order-ticket="orderTicket"
            :order-pay="orderPay"
            :selection="selection"
            @select="emit('select', $event)"
          />
        </ZoneRegion>
        <ZoneRegion
          v-else
          label="Panel → barra inferior"
          :selected="selZone('order_panel')"
          @select="emit('select', { kind: 'zone', zoneKey: 'order_panel' })"
        >
          <div class="m-orderbar">
            <div class="oinfo">
              <div class="ol">3 líneas · Mesa 6</div>
              <div class="ov num">{{ TOTALS.grand }}</div>
            </div>
            <button class="m-cobrar" @click.stop="emit('toggleSheet')">
              <span>Ver pedido</span><span class="amt num">{{ TOTALS.grand }}</span>
            </button>
          </div>
        </ZoneRegion>
      </template>
    </div>
  </div>
</template>

<style scoped>
/* the device screen = the sell terminal's real ground; the custom props cascade
   into the zone components (inherited, so they cross the scoped-style boundary). */
.device {
  /* Carve-out (wayfinder shell-swap #9 §8): this preview simulates the
     FRONTOFFICE touch sell-screen, so its surfaces are pinned to the herb-green
     frontoffice palette — bypassing the backoffice brand→--ui-* shim —
     to stay brand-faithful to the real terminal instead of repainting it in the
     backoffice's green/zinc reskin. The accent surfaces below intentionally
     still follow the shim (only bg/panel are the device's own ground). The
     ink/line vars DO follow the shim (light ink in dark), so the ground must
     flip with the theme too (dark override below) or the preview renders light
     text on a light screen. */
  --screen-bg: #e9e5de; /* frontoffice --bg */
  --screen-panel: #fbfaf7; /* frontoffice --panel */
  background: var(--screen-panel);
  border-radius: 18px;
  box-shadow: var(--shadow);
  border: 1px solid var(--line-strong);
  overflow: hidden;
}
:root[data-theme="dark"] .device {
  --screen-bg: #161311; /* frontoffice dark --bg */
  --screen-panel: #211e1a; /* frontoffice dark --panel */
}
.device.desktop {
  width: 1180px;
}
.device.mobile {
  width: 380px;
  border-radius: 30px;
  border-width: 8px;
  border-color: color-mix(in srgb, var(--ink) 78%, #000);
  padding: 0;
}
.device.mobile .notch {
  height: 26px;
  background: color-mix(in srgb, var(--ink) 78%, #000);
  display: grid;
  place-items: center;
}
.device.mobile .notch::after {
  content: "";
  width: 110px;
  height: 6px;
  border-radius: 99px;
  background: color-mix(in srgb, #fff 25%, transparent);
}
.screen {
  background: var(--screen-bg);
  color: var(--ink);
  position: relative;
}
.screen.d-desktop,
.screen.d-mobile {
  height: 720px;
  display: flex;
  flex-direction: column;
}

/* desktop composition */
.s-body2 {
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
}
.s-leftcol {
  display: flex;
  flex-direction: column;
  min-height: 0;
  min-width: 0;
}
.s-upper {
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
}
.s-upper.col {
  flex-direction: column;
}
.s-footer {
  border-top: 1px solid var(--line);
  background: var(--screen-panel);
}

/* mobile bits */
.m-gridwrap {
  flex: 1;
  min-height: 0;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}
.m-orderbar {
  border-top: 1px solid var(--line);
  background: var(--screen-panel);
  padding: 11px 14px;
  display: flex;
  align-items: center;
  gap: 12px;
}
.m-orderbar .oinfo {
  flex: 1;
}
.m-orderbar .oinfo .ol {
  font-size: 11.5px;
  color: var(--muted);
}
.m-orderbar .oinfo .ov {
  font-size: 19px;
  font-weight: 850;
  letter-spacing: -0.02em;
}
.m-cobrar {
  background: var(--accent);
  color: var(--accent-ink);
  border: none;
  cursor: pointer;
  border-radius: 12px;
  padding: 12px 18px;
  font-weight: 800;
  font-size: 15px;
  display: flex;
  align-items: center;
  gap: 10px;
}
.m-cobrar .amt {
  margin-left: auto;
}

.num {
  font-variant-numeric: tabular-nums;
}
</style>
