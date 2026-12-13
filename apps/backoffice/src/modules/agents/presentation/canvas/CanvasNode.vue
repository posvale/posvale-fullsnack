<script setup lang="ts">
// A Vue Flow custom-node body. Wraps the presentational FlowNode with the
// connection Handles Vue Flow wires edges to: an `in` target and, for the source,
// one `out` — or, for a condición, one source per labelled output port
// (+ `default`) fanned out along the edge. The handle sides follow the flow's
// reading direction (`orient`): left→right lays targets on the left / sources on
// the right; top→bottom puts targets on top / sources on the bottom, so an
// auto-organized vertical flow reads as a straight top-down column. The domain
// model stays framework-free; this is the only place Vue Flow's Handle touches a node.
import { computed } from "vue";
import { Handle, Position } from "@vue-flow/core";
import FlowNode from "./FlowNode.vue";
import { DEFAULT_PORT, OUT_PORT, type Node } from "../../domain/model/flow";

const props = defineProps<{
  node: Node;
  selected: boolean;
  /** This node already has an inbound edge (its `in` anchor is taken — no join). */
  linkedIn?: boolean;
  /** Flow reading direction — orients the handles (default horizontal). */
  orient?: "horizontal" | "vertical";
}>();

// trigger/input are roots (no inbound); salida/output are terminal (no outbound).
const hasTarget = computed(() => props.node.type !== "trigger" && props.node.type !== "input");
const hasSource = computed(() => props.node.type !== "salida" && props.node.type !== "output");
const sourcePorts = computed<string[]>(() =>
  props.node.type === "condicion"
    ? [...props.node.cases.map((c) => c.port), DEFAULT_PORT]
    : [OUT_PORT],
);
const vertical = computed(() => props.orient === "vertical");
const targetPos = computed(() => (vertical.value ? Position.Top : Position.Left));
const sourcePos = computed(() => (vertical.value ? Position.Bottom : Position.Right));
/** Fan a condición's N source handles evenly along the outgoing edge — across the
 *  bottom edge when vertical, down the right edge when horizontal. */
function portStyle(i: number, n: number): Record<string, string> | undefined {
  if (n <= 1) return undefined;
  const pct = `${((i + 1) / (n + 1)) * 100}%`;
  return vertical.value ? { left: pct } : { top: pct };
}
</script>

<template>
  <div class="cn">
    <Handle
      v-if="hasTarget"
      id="in"
      type="target"
      :position="targetPos"
      :connectable="!linkedIn"
      :class="{ linked: linkedIn }"
    />
    <FlowNode :node="node" :selected="selected" />
    <template v-if="hasSource">
      <!-- Source handles stay connectable even when wired → one output can fan out
           to several nodes. -->
      <Handle
        v-for="(port, i) in sourcePorts"
        :id="port"
        :key="port"
        type="source"
        :position="sourcePos"
        :style="portStyle(i, sourcePorts.length)"
      />
    </template>
  </div>
</template>

<style scoped>
.cn {
  position: relative;
}
:deep(.vue-flow__handle) {
  width: 10px;
  height: 10px;
  background: var(--panel);
  border: 2px solid var(--line-strong);
}
:deep(.vue-flow__handle:hover) {
  border-color: var(--accent);
  background: var(--accent-soft);
}
/* an already-linked anchor: filled + non-interactive (no new arrow starts here) */
:deep(.vue-flow__handle.linked) {
  background: var(--muted);
  border-color: var(--muted);
  cursor: default;
}
</style>
