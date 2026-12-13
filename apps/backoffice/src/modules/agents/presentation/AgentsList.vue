<script setup lang="ts">
// «Agentes» — the flows-as-managed-staff list (tickets 01/08). Two on-ramps:
// descríbelo (natural-language brief → a normal 3-node agent flow) and constrúyelo
// (a bare trigger to wire on the canvas). The per-card switch IS the `enabled`
// kill-switch (07). Opening a card routes to the canvas editor.
import { onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import ScreenPanel from "../../../shell/ScreenPanel.vue";
import { useAgents } from "./view-models/useAgents";

const router = useRouter();
const vm = useAgents();
const { flows, loading, error } = vm;

onMounted(vm.load);

const describeOpen = ref(false);
const brief = ref("");

async function open(id: string): Promise<void> {
  await router.push(`/agentes/${id}`);
}
async function onConstruyelo(): Promise<void> {
  const id = await vm.createConstruyelo();
  if (id) await open(id);
}
async function onDescribelo(): Promise<void> {
  const id = await vm.createDescribelo(brief.value);
  describeOpen.value = false;
  brief.value = "";
  if (id) await open(id);
}
</script>

<template>
  <ScreenPanel title="Agentes">
    <template #actions>
      <UButton icon="i-lucide-wand-sparkles" color="neutral" variant="soft" @click="describeOpen = true">
        Descríbelo
      </UButton>
      <UButton icon="i-lucide-plus" color="primary" @click="onConstruyelo">Constrúyelo</UButton>
    </template>

    <section class="wrap">
      <p v-if="error" class="err">{{ error }}</p>
      <p v-if="loading" class="muted">Cargando…</p>

      <p v-else-if="flows.length === 0" class="muted">
        Aún no hay agentes. Empieza con «Descríbelo» o «Constrúyelo».
      </p>

      <div v-else class="grid">
        <article
          v-for="flow in flows"
          :key="flow.id"
          class="card"
          :class="{ off: !flow.enabled }"
          @click="open(flow.id)"
        >
          <header class="card-head">
            <div class="titles">
              <h3>{{ flow.name }}</h3>
              <span class="kind">{{ flow.kind === "subflow" ? "subflujo" : "agente" }}</span>
            </div>
            <div @click.stop>
              <USwitch
                :model-value="flow.enabled"
                :aria-label="flow.enabled ? 'Desactivar' : 'Activar'"
                @update:model-value="vm.toggleEnabled(flow)"
              />
            </div>
          </header>

          <p class="desc">{{ flow.description }}</p>

          <footer class="card-foot">
            <span class="state" :class="flow.enabled ? 'on-badge' : 'off-badge'">
              {{ flow.enabled ? "Activo" : "Pausado" }}
            </span>
            <span class="count">{{ flow.nodes.length }} nodos</span>
            <span class="spacer" />
            <UButton
              icon="i-lucide-trash-2"
              color="neutral"
              variant="ghost"
              size="xs"
              aria-label="Eliminar"
              @click.stop="vm.remove(flow.id)"
            />
            <UButton color="neutral" variant="soft" size="xs" trailing-icon="i-lucide-arrow-right">
              Abrir
            </UButton>
          </footer>
        </article>
      </div>
    </section>

    <!-- descríbelo: a natural-language brief → a normal agent flow. -->
    <UModal v-model:open="describeOpen" title="Describe tu agente">
      <template #body>
        <p class="modal-hint">
          Cuéntale qué quieres que haga. Crearemos un agente con un nodo 🤖 que puedes ajustar después.
        </p>
        <UTextarea
          v-model="brief"
          :rows="4"
          autofocus
          placeholder="p. ej. Cada mañana revisa el stock y propón pedidos a los proveedores que estén bajo mínimos."
          class="w-full"
        />
      </template>
      <template #footer>
        <UButton color="neutral" variant="ghost" @click="describeOpen = false">Cancelar</UButton>
        <UButton color="primary" :disabled="!brief.trim()" @click="onDescribelo">Crear agente</UButton>
      </template>
    </UModal>
  </ScreenPanel>
</template>

<style scoped>
.wrap {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 16px;
}
.card {
  border: 1px solid var(--line);
  background: var(--panel);
  border-radius: var(--radius);
  padding: 16px;
  cursor: pointer;
  transition: border-color 0.15s, box-shadow 0.15s, transform 0.05s;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.card:hover {
  border-color: var(--accent);
  box-shadow: var(--tap);
}
.card.off {
  opacity: 0.72;
}
.card-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}
.titles {
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.titles h3 {
  font-size: 15px;
  font-weight: 750;
  letter-spacing: -0.01em;
  color: var(--ink);
}
.kind {
  font-size: 11px;
  font-weight: 700;
  color: var(--muted);
  text-transform: uppercase;
  letter-spacing: 0.04em;
}
.desc {
  font-size: 13px;
  line-height: 1.45;
  color: var(--muted);
  min-height: 36px;
}
.card-foot {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 2px;
}
.state {
  font-size: 11px;
  font-weight: 800;
  padding: 2px 8px;
  border-radius: 999px;
}
.on-badge {
  background: var(--accent-soft);
  color: var(--accent);
}
.off-badge {
  background: color-mix(in srgb, var(--muted) 16%, transparent);
  color: var(--muted);
}
.count {
  font-size: 12px;
  color: var(--faint);
}
.spacer {
  flex: 1;
}
.muted {
  color: var(--muted);
  font-size: 14px;
  padding: 8px 2px;
}
.err {
  color: var(--danger);
  background: var(--danger-soft);
  padding: 10px 12px;
  border-radius: 9px;
  font-size: 13px;
  font-weight: 600;
}
.modal-hint {
  color: var(--muted);
  font-size: 13px;
  margin-bottom: 10px;
  line-height: 1.45;
}
</style>
