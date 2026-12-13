<script setup lang="ts">
// The agent/flow wrapper config (name · description · enabled) — one form with two
// homes: the header ⚙ Ajustes modal and the properties sidebar shown when no node
// is selected. Mutates via vm.setMeta (persists the whole graph).
import type { FlowEditorVm } from "./view-models/useFlowEditor";

const props = defineProps<{ vm: FlowEditorVm }>();
const flow = props.vm.flow;

const setName = (v: string): void => void props.vm.setMeta({ name: v });
const setDesc = (v: string): void => void props.vm.setMeta({ description: v });
function toggleEnabled(): void {
  if (flow.value) void props.vm.setMeta({ enabled: !flow.value.enabled });
}
</script>

<template>
  <div v-if="flow" class="agent-settings">
    <label class="afld">
      <span>Nombre</span>
      <input :value="flow.name" @change="setName(($event.target as HTMLInputElement).value)" />
    </label>
    <label class="afld">
      <span>Descripción</span>
      <textarea
        :value="flow.description"
        rows="4"
        @change="setDesc(($event.target as HTMLTextAreaElement).value)"
      />
    </label>
    <label class="afld row">
      <span>Activo <small>interruptor de parada</small></span>
      <USwitch :model-value="flow.enabled" @update:model-value="toggleEnabled" />
    </label>
    <p class="hint">La cadencia y los límites se editan en el nodo Disparador.</p>
  </div>
</template>

<style scoped>
.agent-settings {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.afld {
  display: flex;
  flex-direction: column;
  gap: 5px;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--muted);
}
.afld.row {
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
}
.afld small {
  font-weight: 600;
  color: var(--faint);
}
.afld input,
.afld textarea {
  font-family: inherit;
  font-size: 13px;
  color: var(--ink);
  background: var(--panel-2);
  border: 1px solid var(--line-strong);
  border-radius: 8px;
  padding: 7px 9px;
}
.afld textarea {
  width: 100%;
  resize: vertical;
}
.hint {
  font-size: 11.5px;
  color: var(--muted);
  line-height: 1.4;
}
</style>
