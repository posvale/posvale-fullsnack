<script setup lang="ts">
// The top-bar zone as a selectable region, with its two nested action-slot
// regions wired in. Identical desktop and mobile, so both compositions render this
// one component instead of repeating the block. It owns only the wiring (which
// region is selected, the select emits); the visuals live in ZoneRegion /
// TopBarZone / ActionSlotButtons.
import type { Selection } from "../useScreenDesigner";
import type { ActionSlot, StatusProps } from "../../domain/model/layout";
import ZoneRegion from "./ZoneRegion.vue";
import TopBarZone from "./TopBarZone.vue";
import ActionSlotButtons from "./ActionSlotButtons.vue";

const props = defineProps<{
  status: StatusProps;
  topLeft?: ActionSlot;
  topRight?: ActionSlot;
  selection: Selection;
}>();
const emit = defineEmits<{ select: [sel: Exclude<Selection, null>] }>();

function selZone(): boolean {
  return props.selection?.kind === "zone" && props.selection.zoneKey === "top_bar";
}
function selSlot(slotKey: string): boolean {
  return (
    props.selection?.kind === "slot" &&
    props.selection.zoneKey === "top_bar" &&
    props.selection.slotKey === slotKey
  );
}
</script>

<template>
  <ZoneRegion
    label="Barra superior"
    :selected="selZone()"
    @select="emit('select', { kind: 'zone', zoneKey: 'top_bar' })"
  >
    <TopBarZone
      :show-shift="status.showShift"
      :show-waiter="status.showWaiter"
      :show-clock="status.showClock"
    >
      <template #left>
        <ZoneRegion
          v-if="topLeft?.enabled"
          label="Acciones · izq."
          :selected="selSlot('top_bar_left')"
          @select="emit('select', { kind: 'slot', zoneKey: 'top_bar', slotKey: 'top_bar_left' })"
        >
          <ActionSlotButtons
            :purpose="topLeft.purpose"
            :actions="topLeft.actions"
            variant="row"
            :columns="topLeft.columns"
            compact
          />
        </ZoneRegion>
      </template>
      <template #right>
        <ZoneRegion
          v-if="topRight?.enabled"
          label="Acciones · der."
          :selected="selSlot('top_bar_right')"
          @select="emit('select', { kind: 'slot', zoneKey: 'top_bar', slotKey: 'top_bar_right' })"
        >
          <ActionSlotButtons
            :purpose="topRight.purpose"
            :actions="topRight.actions"
            variant="row"
            :columns="topRight.columns"
            compact
          />
        </ZoneRegion>
      </template>
    </TopBarZone>
  </ZoneRegion>
</template>
