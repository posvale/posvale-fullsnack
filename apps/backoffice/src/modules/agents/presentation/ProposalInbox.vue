<script setup lang="ts">
// «Propuestas» — the decide-then-apply inbox (ticket 03). Per-line approve / reject
// / edit (edit changes only the line's structured args → edited_args, never free
// text); one Aplicar replays the approved set and re-validates vs live data
// (soft-drift → confirm the delta; hard-conflict → the line fails, the rest
// commit → partially_applied). Expired proposals drop from the active inbox.
import { computed, onMounted, ref } from "vue";
import ScreenPanel from "../../../shell/ScreenPanel.vue";
import { useInbox } from "./view-models/useInbox";
import { formatCents } from "../node-meta";
import { effectiveArgs, type Proposal, type ProposalLine, type ProposalStatus } from "../domain/model/proposal";

const vm = useInbox();
onMounted(vm.load);

const STATUS_LABEL: Record<ProposalStatus, string> = {
  pending: "Pendiente",
  applied: "Aplicada",
  partially_applied: "Aplicada en parte",
  rejected: "Rechazada",
  expired: "Caducada",
};

interface EditRow {
  insumo_id: string;
  name: string;
  unit_cost_cents: number;
  qty: number;
}
const editing = ref<{ proposal: Proposal; line: ProposalLine; rows: EditRow[] } | null>(null);
// UModal's `open` must be a boolean — keep the editing payload separate.
const editOpen = computed({
  get: () => editing.value !== null,
  set: (v: boolean) => {
    if (!v) editing.value = null;
  },
});

function argLines(line: ProposalLine): Array<{ insumo_id: string; qty: number; unit_cost_cents: number }> {
  const args = effectiveArgs(line) as { lines?: Array<{ insumo_id: string; qty: number; unit_cost_cents: number }> };
  return args.lines ?? [];
}

function openEdit(proposal: Proposal, line: ProposalLine): void {
  const rows = argLines(line).map((l, i) => ({
    insumo_id: l.insumo_id,
    name: String(line.preview_lines[i]?.insumo_name ?? l.insumo_id),
    unit_cost_cents: l.unit_cost_cents,
    qty: l.qty,
  }));
  editing.value = { proposal, line, rows };
}

async function saveEdit(): Promise<void> {
  const e = editing.value;
  if (!e) return;
  const supplier_id = (effectiveArgs(e.line) as { supplier_id?: string }).supplier_id ?? "";
  const newArgs = {
    supplier_id,
    lines: e.rows.map((r) => ({ insumo_id: r.insumo_id, qty: r.qty, unit_cost_cents: r.unit_cost_cents })),
  };
  const previewLines = e.rows.map((r) => ({
    insumo_name: r.name,
    qty: r.qty,
    unit_cost_cents: r.unit_cost_cents,
    line_total_cents: r.qty * r.unit_cost_cents,
  }));
  const total = previewLines.reduce((s, l) => s + l.line_total_cents, 0);
  await vm.editLine(e.proposal, e.line, newArgs, previewLines, total);
  editing.value = null;
}

function driftFor(p: Proposal) {
  return vm.drifts.value[p.id] ?? [];
}
function canApply(p: Proposal): boolean {
  return p.lines.some((l) => l.decision === "approved" && !l.applied_at && !l.failure);
}
async function applyDrift(p: Proposal): Promise<void> {
  await vm.apply(p, new Set(driftFor(p).map((d) => d.lineId)));
}

const hasActive = computed(() => vm.activeProposals.value.length > 0);
</script>

<template>
  <ScreenPanel title="Propuestas">
    <section class="wrap">
      <p v-if="vm.error.value" class="err">{{ vm.error.value }}</p>
      <p v-if="vm.loading.value" class="muted">Cargando…</p>

      <template v-else>
        <h2 class="sec">Activas</h2>
        <p v-if="!hasActive" class="muted">No hay propuestas pendientes. Ejecuta un agente para generar propuestas.</p>

        <article v-for="p in vm.activeProposals.value" :key="p.id" class="prop">
          <header class="prop-head">
            <div>
              <h3>{{ p.title }}</h3>
              <p class="rationale">{{ p.rationale }}</p>
            </div>
            <span class="agent">{{ p.flow_name }}</span>
          </header>

          <div v-for="line in p.lines" :key="line.id" class="line" :class="{ done: line.applied_at, fail: line.failure }">
            <div class="line-head">
              <span class="line-label">{{ line.label }}</span>
              <span class="line-total">{{ formatCents(line.total_cents) }}</span>
            </div>

            <table class="preview">
              <tbody>
                <tr v-for="(row, i) in line.preview_lines" :key="i">
                  <td>{{ row.insumo_name }}</td>
                  <td class="num">{{ row.qty }} {{ row.unit ?? "" }}</td>
                  <td class="num">{{ formatCents(Number(row.unit_cost_cents)) }}</td>
                  <td class="num strong">{{ formatCents(Number(row.line_total_cents)) }}</td>
                </tr>
              </tbody>
            </table>

            <p v-if="line.failure" class="line-fail">⚠ {{ line.failure }}</p>
            <p v-else-if="line.applied_at" class="line-ok">✓ Aplicada</p>

            <div v-else class="line-actions">
              <UButton
                size="xs"
                :variant="line.decision === 'approved' ? 'solid' : 'soft'"
                :color="line.decision === 'approved' ? 'primary' : 'neutral'"
                icon="i-lucide-check"
                @click="vm.setDecision(p, line, 'approved')"
              >
                Aprobar
              </UButton>
              <UButton
                size="xs"
                :variant="line.decision === 'rejected' ? 'solid' : 'soft'"
                :color="line.decision === 'rejected' ? 'error' : 'neutral'"
                icon="i-lucide-x"
                @click="vm.setDecision(p, line, 'rejected')"
              >
                Rechazar
              </UButton>
              <UButton size="xs" variant="ghost" color="neutral" icon="i-lucide-pencil" @click="openEdit(p, line)">
                Editar
              </UButton>
              <span v-if="line.edited_args" class="edited">editada</span>
            </div>
          </div>

          <!-- soft-drift confirmation -->
          <div v-if="driftFor(p).length" class="drift">
            <p>
              ⚠ El coste ha cambiado desde que se propuso:
              <template v-for="d in driftFor(p)" :key="d.lineId">
                {{ formatCents(d.was) }} → <strong>{{ formatCents(d.now) }}</strong>
              </template>
            </p>
            <UButton size="xs" color="primary" @click="applyDrift(p)">Aplicar con el nuevo coste</UButton>
          </div>

          <footer class="prop-foot">
            <span class="expiry">Caduca {{ new Date(p.expires_at).toLocaleDateString("es-ES") }}</span>
            <span class="spacer" />
            <UButton
              color="primary"
              icon="i-lucide-check-check"
              :loading="vm.applying.value === p.id"
              :disabled="!canApply(p)"
              @click="vm.apply(p)"
            >
              Aplicar
            </UButton>
          </footer>
        </article>

        <h2 class="sec">Historial</h2>
        <p v-if="vm.historyProposals.value.length === 0" class="muted">Sin historial.</p>
        <article v-for="p in vm.historyProposals.value" :key="p.id" class="prop hist">
          <header class="prop-head">
            <div>
              <h3>{{ p.title }}</h3>
              <p class="rationale">{{ p.rationale }}</p>
            </div>
            <span class="status" :class="vm.statusOf(p)">{{ STATUS_LABEL[vm.statusOf(p)] }}</span>
          </header>
          <div v-for="line in p.lines" :key="line.id" class="line-mini">
            <span>{{ line.label }} · {{ formatCents(line.total_cents) }}</span>
            <span v-if="line.applied_at" class="mini ok">✓ aplicada</span>
            <span v-else-if="line.failure" class="mini fail">⚠ falló</span>
            <span v-else class="mini">—</span>
          </div>
        </article>
      </template>
    </section>

    <!-- structured edit: adjust quantities (within the zod shape, never free text) -->
    <UModal v-model:open="editOpen" :title="editing?.line.label ?? 'Editar'">
      <template #body>
        <div v-if="editing" class="edit">
          <div v-for="row in editing.rows" :key="row.insumo_id" class="edit-row">
            <span class="edit-name">{{ row.name }}</span>
            <span class="edit-cost">{{ formatCents(row.unit_cost_cents) }} / ud.</span>
            <input v-model.number="row.qty" type="number" min="1" class="edit-qty" />
            <span class="edit-line-total">{{ formatCents(row.qty * row.unit_cost_cents) }}</span>
          </div>
        </div>
      </template>
      <template #footer>
        <UButton color="neutral" variant="ghost" @click="editing = null">Cancelar</UButton>
        <UButton color="primary" @click="saveEdit">Guardar cambios</UButton>
      </template>
    </UModal>
  </ScreenPanel>
</template>

<style scoped>
.wrap {
  display: flex;
  flex-direction: column;
  gap: 12px;
  max-width: 760px;
}
.sec {
  font-size: 13px;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--faint);
  margin-top: 10px;
}
.muted {
  color: var(--muted);
  font-size: 14px;
}
.err {
  color: var(--danger);
  background: var(--danger-soft);
  padding: 10px 12px;
  border-radius: 9px;
  font-size: 13px;
}
.prop {
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--panel);
  padding: 16px;
}
.prop.hist {
  opacity: 0.85;
}
.prop-head {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  align-items: flex-start;
  margin-bottom: 10px;
}
.prop-head h3 {
  font-size: 15px;
  font-weight: 750;
  color: var(--ink);
}
.rationale {
  font-size: 12.5px;
  color: var(--muted);
  margin-top: 2px;
}
.agent {
  font-size: 11px;
  font-weight: 700;
  color: var(--muted);
  background: var(--panel-2);
  padding: 3px 8px;
  border-radius: 999px;
  white-space: nowrap;
}
.line {
  border: 1px solid var(--line);
  border-radius: 10px;
  padding: 11px 12px;
  margin-top: 8px;
  background: var(--panel-2);
}
.line.done {
  border-color: var(--accent);
}
.line.fail {
  border-color: var(--danger);
}
.line-head {
  display: flex;
  justify-content: space-between;
  font-weight: 700;
  color: var(--ink);
  font-size: 13.5px;
}
.preview {
  width: 100%;
  margin: 8px 0 4px;
  border-collapse: collapse;
  font-size: 12.5px;
}
.preview td {
  padding: 3px 4px;
  color: var(--muted);
  border-bottom: 1px solid var(--line);
}
.preview .num {
  text-align: right;
  white-space: nowrap;
}
.preview .strong {
  color: var(--ink);
  font-weight: 700;
}
.line-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 8px;
}
.edited {
  font-size: 11px;
  font-weight: 700;
  color: var(--accent);
}
.line-fail {
  color: var(--danger);
  font-size: 12.5px;
  font-weight: 600;
  margin-top: 6px;
}
.line-ok {
  color: var(--accent);
  font-size: 12.5px;
  font-weight: 600;
  margin-top: 6px;
}
.drift {
  margin-top: 10px;
  padding: 10px 12px;
  border-radius: 10px;
  background: color-mix(in srgb, #b57a1e 12%, transparent);
  border: 1px solid color-mix(in srgb, #b57a1e 40%, transparent);
  font-size: 12.5px;
  color: var(--ink);
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.prop-foot {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 12px;
}
.expiry {
  font-size: 12px;
  color: var(--faint);
}
.spacer {
  flex: 1;
}
.status {
  font-size: 11px;
  font-weight: 800;
  padding: 2px 8px;
  border-radius: 999px;
  white-space: nowrap;
}
.status.applied {
  background: var(--accent-soft);
  color: var(--accent);
}
.status.partially_applied {
  background: color-mix(in srgb, #b57a1e 20%, transparent);
  color: #a06a12;
}
.status.rejected,
.status.expired {
  background: color-mix(in srgb, var(--muted) 16%, transparent);
  color: var(--muted);
}
.line-mini {
  display: flex;
  justify-content: space-between;
  font-size: 12.5px;
  color: var(--muted);
  padding: 4px 0;
  border-top: 1px solid var(--line);
}
.mini {
  font-weight: 700;
}
.mini.ok {
  color: var(--accent);
}
.mini.fail {
  color: var(--danger);
}
.edit {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.edit-row {
  display: grid;
  grid-template-columns: 1fr auto 72px 80px;
  gap: 8px;
  align-items: center;
  font-size: 13px;
}
.edit-name {
  color: var(--ink);
  font-weight: 600;
}
.edit-cost {
  font-size: 12px;
  color: var(--muted);
}
.edit-qty {
  font-family: inherit;
  font-size: 13px;
  color: var(--ink);
  background: var(--panel-2);
  border: 1px solid var(--line-strong);
  border-radius: 8px;
  padding: 5px 7px;
}
.edit-line-total {
  text-align: right;
  font-weight: 700;
  color: var(--ink);
}
</style>
