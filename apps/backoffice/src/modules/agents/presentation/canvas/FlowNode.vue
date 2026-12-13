<script setup lang="ts">
// One node box on the canvas — purely presentational (positioning + drag live in
// FlowCanvas). Renders the type icon/label, a one-line config summary, and, for a
// condición, its N labelled output ports (→ concrete branch paths). A subflow
// shows an "opaque stacked" affordance + an Abrir hint (holds a flowRef).
import { computed } from "vue";
import type { Node } from "../../domain/model/flow";
import { NODE_META, nodeSummary } from "../../node-meta";

const props = defineProps<{ node: Node; selected: boolean }>();
const meta = computed(() => NODE_META[props.node.type]);
// A capability node's tone reflects read vs write (the palette groups them so).
const tone = computed(() =>
  props.node.type === "capability" && props.node.access === "write" ? "write" : meta.value.tone,
);
const isSubflow = computed(() => props.node.type === "subflow");
const ports = computed(() =>
  props.node.type === "condicion"
    ? [...props.node.cases.map((c) => c.label), "por defecto"]
    : [],
);
</script>

<template>
  <div class="node" :class="[`tone-${tone}`, { sel: selected, stacked: isSubflow }]">
    <div class="row">
      <span class="badge"><UIcon :name="meta.icon" /></span>
      <div class="text">
        <div class="title">{{ node.type === "ia" ? "🤖 IA" : meta.label }}</div>
        <div class="sub">{{ nodeSummary(node) }}</div>
      </div>
    </div>
    <div v-if="ports.length" class="ports">
      <span v-for="p in ports" :key="p" class="port">{{ p }}</span>
    </div>
    <div v-if="isSubflow" class="abrir">Abrir ↗</div>
  </div>
</template>

<style scoped>
.node {
  /* 180 = 9 × the 20px canvas grid, so both node edges land on grid lines. */
  width: 180px;
  background: var(--panel);
  border: 1.5px solid var(--line-strong);
  border-radius: 12px;
  padding: 10px 12px;
  box-shadow: var(--tap);
  user-select: none;
  border-left-width: 4px;
}
.node.sel {
  border-color: var(--accent);
  box-shadow: 0 0 0 3px var(--accent-soft);
}
.node.stacked {
  box-shadow: var(--tap), 4px 4px 0 -1px var(--panel-2), 4px 4px 0 var(--line);
}
.row {
  display: flex;
  gap: 9px;
  align-items: center;
}
.badge {
  width: 28px;
  height: 28px;
  border-radius: 8px;
  display: grid;
  place-items: center;
  background: var(--panel-2);
  color: var(--ink);
  font-size: 16px;
  flex: none;
}
.text {
  min-width: 0;
}
.title {
  font-size: 13px;
  font-weight: 750;
  color: var(--ink);
  line-height: 1.2;
}
.sub {
  font-size: 11.5px;
  color: var(--muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 140px;
  margin-top: 1px;
}
.ports {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 8px;
}
.port {
  font-size: 10px;
  font-weight: 700;
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--panel-2);
  color: var(--muted);
  border: 1px solid var(--line);
}
.abrir {
  margin-top: 7px;
  font-size: 11px;
  font-weight: 700;
  color: var(--accent);
}

/* tone accents on the left border + badge */
.tone-trigger {
  border-left-color: #b57a1e;
}
.tone-trigger .badge {
  color: #b57a1e;
}
.tone-read {
  border-left-color: #3c79a0;
}
.tone-read .badge {
  color: #3c79a0;
}
.tone-write {
  border-left-color: #b23a2e;
}
.tone-write .badge {
  color: #b23a2e;
}
.tone-logic {
  border-left-color: #8a5ca6;
}
.tone-logic .badge {
  color: #8a5ca6;
}
.tone-ia {
  border-left-color: var(--accent);
}
.tone-salida {
  border-left-color: #2f8f6b;
}
.tone-salida .badge {
  color: #2f8f6b;
}
.tone-structural {
  border-left-color: var(--faint);
}
</style>
