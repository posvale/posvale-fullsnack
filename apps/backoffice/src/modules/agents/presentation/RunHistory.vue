<script setup lang="ts">
// Per-agent run history (ticket 07) — renders `run.status` truthfully, incl. the
// seeded `refused` + `incomplete` runs. Never a false success, never a hung state.
import { computed, onMounted, ref } from "vue";
import { proposalRepository } from "../../../di/container";
import { formatCents } from "../node-meta";
import type { Run, RunStatus } from "../domain/model/run";

const props = defineProps<{ flowId: string }>();

const runs = ref<Run[]>([]);
const error = ref<string | null>(null);

const STATUS: Record<RunStatus, { label: string; tone: string }> = {
  ok: { label: "Completado", tone: "ok" },
  failed: { label: "Falló", tone: "bad" },
  incomplete: { label: "Incompleto", tone: "warn" },
  refused: { label: "Rechazado", tone: "warn" },
  over_budget: { label: "Presupuesto excedido", tone: "bad" },
  timeout: { label: "Tiempo agotado", tone: "bad" },
};

const flowRuns = computed(() =>
  [...runs.value]
    .filter((r) => r.flow_id === props.flowId)
    .sort((a, b) => b.started_at.localeCompare(a.started_at)),
);

function when(iso: string): string {
  return new Date(iso).toLocaleString("es-ES", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

onMounted(async () => {
  (await proposalRepository.listRuns()).match(
    (r) => {
      runs.value = r;
    },
    (e) => {
      error.value = e.message;
    },
  );
});
</script>

<template>
  <div class="hist">
    <p v-if="error" class="err">{{ error }}</p>
    <p v-if="flowRuns.length === 0" class="muted">Aún no se ha ejecutado.</p>

    <article v-for="run in flowRuns" :key="run.id" class="run">
      <div class="run-head">
        <span class="badge" :class="STATUS[run.status].tone">{{ STATUS[run.status].label }}</span>
        <span class="time">{{ when(run.started_at) }}</span>
      </div>
      <p v-if="run.note" class="note">{{ run.note }}</p>
      <div class="meta">
        <span v-if="run.proposal_ids.length">{{ run.proposal_ids.length }} propuesta(s)</span>
        <span v-if="run.usage.cost_cents != null">{{ formatCents(run.usage.cost_cents) }}</span>
        <span v-if="run.usage.iterations != null">{{ run.usage.iterations }} iter.</span>
      </div>
    </article>
  </div>
</template>

<style scoped>
.hist {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.muted {
  color: var(--muted);
  font-size: 13px;
}
.err {
  color: var(--danger);
  font-size: 13px;
}
.run {
  border: 1px solid var(--line);
  border-radius: 10px;
  padding: 10px 12px;
  background: var(--panel-2);
}
.run-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.badge {
  font-size: 11px;
  font-weight: 800;
  padding: 2px 8px;
  border-radius: 999px;
}
.badge.ok {
  background: var(--accent-soft);
  color: var(--accent);
}
.badge.warn {
  background: color-mix(in srgb, #b57a1e 20%, transparent);
  color: #a06a12;
}
.badge.bad {
  background: var(--danger-soft);
  color: var(--danger);
}
.time {
  font-size: 12px;
  color: var(--faint);
}
.note {
  font-size: 12.5px;
  color: var(--muted);
  margin-top: 6px;
  line-height: 1.4;
}
.meta {
  display: flex;
  gap: 12px;
  margin-top: 7px;
  font-size: 11.5px;
  color: var(--faint);
  font-weight: 600;
}
</style>
