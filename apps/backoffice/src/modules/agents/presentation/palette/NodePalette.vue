<script setup lang="ts">
// The node palette (ticket 08) — the toolbox of control-flow node types + the
// capability bundles. Reads the SAME `paletteItems` list the connect-drop menu
// uses (one source of truth), here grouped into headed sections. Clicking adds a
// node to the canvas, auto-wired after the selected node.
import type { FlowEditorVm } from "../view-models/useFlowEditor";
import { paletteGroups, type PaletteItem } from "./palette-items";

const props = defineProps<{ vm: FlowEditorVm }>();

const groups = paletteGroups();

function add(item: PaletteItem): void {
  if (item.kind === "capability") {
    void props.vm.addNode("capability", { bundleRef: item.bundleRef, access: item.access });
  } else {
    void props.vm.addNode(item.type);
  }
}
</script>

<template>
  <aside class="palette">
    <template v-for="g in groups" :key="g.group">
      <div class="grp">{{ g.group }}</div>
      <button
        v-for="item in g.items"
        :key="item.kind === 'node' ? item.type : item.bundleRef"
        class="item"
        :title="item.title"
        @click="add(item)"
      >
        <span class="ic" :class="item.kind === 'capability' ? item.access : ''">
          <UIcon :name="item.icon" />
        </span>
        <span>{{ item.label }}</span>
      </button>
    </template>
  </aside>
</template>

<style scoped>
.palette {
  width: 208px;
  border-right: 1px solid var(--line);
  background: var(--panel);
  padding: 12px 10px;
  overflow-y: auto;
  height: 100%;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.grp {
  font-size: 11px;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--faint);
  margin: 12px 4px 4px;
}
.grp:first-child {
  margin-top: 0;
}
.item {
  display: flex;
  align-items: center;
  gap: 9px;
  width: 100%;
  text-align: left;
  padding: 8px 9px;
  border: 1px solid var(--line);
  background: var(--panel-2);
  border-radius: 9px;
  cursor: pointer;
  font-family: inherit;
  font-size: 13px;
  font-weight: 650;
  color: var(--ink);
  transition: border-color 0.12s, transform 0.05s;
}
.item:hover {
  border-color: var(--accent);
}
.item:active {
  transform: translateY(1px);
}
.ic {
  width: 24px;
  height: 24px;
  border-radius: 7px;
  display: grid;
  place-items: center;
  background: var(--panel);
  color: var(--ink);
  flex: none;
}
.ic.read {
  color: #3c79a0;
}
.ic.write {
  color: var(--danger);
}
</style>
