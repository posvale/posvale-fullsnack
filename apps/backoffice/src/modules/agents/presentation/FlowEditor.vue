<script setup lang="ts">
// The flow-canvas editor page (tickets 08/01) — graduates the validated proto onto
// the Flow + registry seams. Composes the palette · canvas · inspector, the ⚙
// Ajustes wrapper config, and "Ejecutar ahora" (compile + interpret against the
// mock → proposals). The editor mutates the live reactive flow and persists the
// whole graph via `saveFlow`.
import { computed, onMounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import ScreenPanel from "../../../shell/ScreenPanel.vue";
import { useFlowEditor } from "./view-models/useFlowEditor";
import FlowCanvas from "./canvas/FlowCanvas.vue";
import NodeInspector from "./inspector/NodeInspector.vue";
import NodePalette from "./palette/NodePalette.vue";
import RunHistory from "./RunHistory.vue";
import AgentSettings from "./AgentSettings.vue";
import CanvasActionBar from "./CanvasActionBar.vue";

const route = useRoute();
const router = useRouter();
const vm = useFlowEditor();
const flow = vm.flow;

const canvasRef = ref<InstanceType<typeof FlowCanvas> | null>(null);
const settingsOpen = ref(false);
const showHistory = ref(false);

onMounted(() => vm.load(String(route.params.id)));

const proposalCount = computed(() => vm.lastRun.value?.proposals.length ?? 0);
</script>

<template>
  <ScreenPanel :ui="{ body: 'p-0 gap-0 overflow-hidden' }">
    <template #title>
      <UButton
        icon="i-lucide-arrow-left"
        color="neutral"
        variant="ghost"
        size="sm"
        aria-label="Volver a Agentes"
        @click="router.push('/agentes')"
      />
      <span class="pnl-name">{{ flow?.name ?? "Agente" }}</span>
    </template>

    <template #actions>
      <span v-if="flow" class="enable">
        <USwitch
          :model-value="flow.enabled"
          @update:model-value="vm.setMeta({ enabled: !flow!.enabled })"
        />
        <span class="enable-lbl">{{ flow.enabled ? "Activo" : "Pausado" }}</span>
      </span>
      <UButton icon="i-lucide-history" color="neutral" variant="ghost" @click="showHistory = !showHistory">
        Historial
      </UButton>
      <UButton icon="i-lucide-settings" color="neutral" variant="ghost" @click="settingsOpen = true">
        Ajustes
      </UButton>
      <UButton icon="i-lucide-play" color="primary" :loading="vm.running.value" @click="vm.runNow">
        Ejecutar ahora
      </UButton>
    </template>

    <section class="editor">
      <p v-if="vm.error.value" class="err">{{ vm.error.value }}</p>

      <div v-if="flow" class="panes">
        <NodePalette :vm="vm" />
        <div class="canvas-col">
          <CanvasActionBar
            :vm="vm"
            @delete="canvasRef?.deleteSelection()"
            @duplicate="canvasRef?.duplicate()"
            @copy="canvasRef?.copy()"
            @paste="canvasRef?.paste()"
            @select-all="canvasRef?.selectAll()"
            @fit="canvasRef?.fitToSelection()"
            @align="canvasRef?.alignSelected($event)"
            @auto-arrange="canvasRef?.requestAutoArrange($event)"
          />
          <FlowCanvas ref="canvasRef" :vm="vm" />
        </div>
        <NodeInspector :vm="vm" />
      </div>
      <p v-else class="loading">Cargando…</p>

      <!-- run result banner -->
      <transition name="slide">
        <div v-if="vm.runError.value" class="banner err-banner">
          <UIcon name="i-lucide-alert-triangle" />
          <span>No se pudo ejecutar: {{ vm.runError.value }}</span>
          <UButton size="xs" variant="ghost" color="neutral" @click="vm.runError.value = null">Cerrar</UButton>
        </div>
        <div v-else-if="vm.lastRun.value" class="banner ok-banner">
          <UIcon name="i-lucide-check-circle" />
          <span v-if="proposalCount > 0">
            Ejecución completada · <strong>{{ proposalCount }}</strong> propuesta(s) generada(s).
          </span>
          <span v-else>Ejecución completada · sin propuestas.</span>
          <UButton
            v-if="proposalCount > 0"
            size="xs"
            color="primary"
            trailing-icon="i-lucide-arrow-right"
            @click="router.push('/propuestas')"
          >
            Ver propuestas
          </UButton>
          <UButton size="xs" variant="ghost" color="neutral" @click="vm.lastRun.value = null">Cerrar</UButton>
        </div>
      </transition>

      <!-- run history slide-over -->
      <transition name="slide">
        <div v-if="showHistory && flow" class="history">
          <div class="history-head">
            <h3>Historial de ejecuciones</h3>
            <UButton icon="i-lucide-x" variant="ghost" color="neutral" size="xs" aria-label="Cerrar" @click="showHistory = false" />
          </div>
          <RunHistory :flow-id="flow.id" />
        </div>
      </transition>
    </section>

    <!-- ⚙ Ajustes: the flow wrapper config (same form the properties sidebar shows) -->
    <UModal v-model:open="settingsOpen" title="Ajustes del agente">
      <template #body>
        <AgentSettings :vm="vm" />
      </template>
    </UModal>
  </ScreenPanel>
</template>

<style scoped>
.pnl-name {
  font-weight: 800;
  letter-spacing: -0.02em;
  margin-left: 4px;
}
.enable {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  margin-right: 6px;
}
.enable-lbl {
  font-size: 12.5px;
  font-weight: 700;
  color: var(--muted);
}
.editor {
  position: relative;
  height: 100%;
  display: flex;
  flex-direction: column;
  min-height: 0;
}
.panes {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: 208px 1fr 300px;
}
/* middle column: the action bar sits above the canvas (only the canvas width);
   the palette and inspector columns stay full-height either side. */
.canvas-col {
  display: grid;
  grid-template-rows: auto 1fr;
  min-width: 0;
  min-height: 0;
}
.loading {
  padding: 40px;
  color: var(--faint);
}
.err {
  padding: 10px 12px;
  background: var(--danger-soft);
  color: var(--danger);
  font-size: 13px;
  font-weight: 600;
}
.banner {
  position: absolute;
  left: 50%;
  bottom: 20px;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 14px;
  border-radius: 12px;
  font-size: 13.5px;
  font-weight: 650;
  box-shadow: var(--shadow);
  z-index: 20;
}
.ok-banner {
  background: var(--panel);
  border: 1px solid var(--accent);
  color: var(--ink);
}
.ok-banner :deep(.iconify) {
  color: var(--accent);
}
.err-banner {
  background: var(--panel);
  border: 1px solid var(--danger);
  color: var(--danger);
}
.history {
  position: absolute;
  top: 0;
  right: 0;
  width: 380px;
  height: 100%;
  background: var(--panel);
  border-left: 1px solid var(--line);
  box-shadow: var(--shadow);
  padding: 14px;
  overflow-y: auto;
  z-index: 25;
}
.history-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
}
.history-head h3 {
  font-size: 14px;
  font-weight: 750;
  color: var(--ink);
}
.slide-enter-active,
.slide-leave-active {
  transition: opacity 0.2s, transform 0.2s;
}
.slide-enter-from,
.slide-leave-to {
  opacity: 0;
  transform: translateX(20px);
}
</style>
