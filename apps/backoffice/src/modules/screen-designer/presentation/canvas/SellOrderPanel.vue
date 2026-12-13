<script setup lang="ts">
// The order panel with its two nested action-slot regions (ticket/line ops above
// the footer, payment ops below the totals) wired in. Used by both the desktop
// order column and the mobile order sheet, so the block isn't repeated. The outer
// order ZoneRegion stays with the caller (its label / span / selection differ per
// composition); this owns the inner panel + slot regions.
import type { Selection } from "../useScreenDesigner";
import type { ActionSlot, TicketProps } from "../../domain/model/layout";
import ZoneRegion from "./ZoneRegion.vue";
import OrderPanelZone from "./OrderPanelZone.vue";
import ActionSlotButtons from "./ActionSlotButtons.vue";

const props = defineProps<{
  ticket: TicketProps;
  orderTicket?: ActionSlot;
  orderPay?: ActionSlot;
  selection: Selection;
}>();
const emit = defineEmits<{ select: [sel: Exclude<Selection, null>] }>();

function selSlot(slotKey: string): boolean {
  return (
    props.selection?.kind === "slot" &&
    props.selection.zoneKey === "order_panel" &&
    props.selection.slotKey === slotKey
  );
}
</script>

<template>
  <OrderPanelZone
    :show-totals="ticket.showTotals"
    :show-tax-breakdown="ticket.showTaxBreakdown"
    :big-cobrar="ticket.bigCobrar"
  >
    <template #line-actions>
      <ZoneRegion
        v-if="orderTicket?.enabled"
        label="Acciones ticket/línea"
        :selected="selSlot('order_ticket')"
        @select="emit('select', { kind: 'slot', zoneKey: 'order_panel', slotKey: 'order_ticket' })"
      >
        <ActionSlotButtons
          :purpose="orderTicket.purpose"
          :actions="orderTicket.actions"
          variant="grid"
          :columns="orderTicket.columns"
        />
      </ZoneRegion>
    </template>
    <template #pay-actions>
      <ZoneRegion
        v-if="orderPay?.enabled"
        label="Acciones de cobro"
        :selected="selSlot('order_pay')"
        @select="emit('select', { kind: 'slot', zoneKey: 'order_panel', slotKey: 'order_pay' })"
      >
        <ActionSlotButtons
          :purpose="orderPay.purpose"
          :actions="orderPay.actions"
          variant="grid"
          :columns="orderPay.columns"
        />
      </ZoneRegion>
    </template>
  </OrderPanelZone>
</template>
