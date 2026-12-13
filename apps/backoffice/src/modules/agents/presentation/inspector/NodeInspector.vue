<script setup lang="ts">
// The per-node-type inspector (ticket 08) — an exhaustive switch on `node.type`.
// It mutates the live reactive working copy and persists the whole graph on every
// change (schema-/screen-designer discipline). The 🤖 node's inspector IS the
// agent-config surface (prompt + capability-bundle grants → grantedBundleRefs);
// the trigger holds the schedule + the ⚙ guardrail fields (07); condición
// edits/labels its N cases; capability picks a bundle; filtro/condición use the
// field/op/value builder.
import { computed } from "vue";
import type { FlowEditorVm } from "../view-models/useFlowEditor";
import { NODE_META } from "../../node-meta";
import { PREDICATE_OPS, type Predicate } from "../../domain/model/item";
import { capabilityRegistry } from "../../domain/registry/capability-registry";
import AgentSettings from "../AgentSettings.vue";
import type {
  AiNode,
  BucleNode,
  CapabilityNode,
  CondicionNode,
  FiltroNode,
  SalidaNode,
  SubflowNode,
  TriggerNode,
} from "../../domain/model/flow";

const props = defineProps<{ vm: FlowEditorVm }>();
const node = computed(() => props.vm.selectedNode.value);
const persist = (): void => void props.vm.persist();

// Multi-selection → a short notice; the align/duplicate/delete controls live in the
// editor action bar above the canvas.
const selCount = computed(() => props.vm.selectedIds.value.length);
const multi = computed(() => selCount.value >= 2);

// Typed views (each null unless that is the selected node's type).
const asType = <T,>(t: string) =>
  computed(() => (node.value?.type === t ? (node.value as unknown as T) : null));
const trigger = asType<TriggerNode>("trigger");
const cap = asType<CapabilityNode>("capability");
const cond = asType<CondicionNode>("condicion");
const filt = asType<FiltroNode>("filtro");
const loop = asType<BucleNode>("bucle");
const ai = asType<AiNode>("ia");
const salida = asType<SalidaNode>("salida");
const subflow = asType<SubflowNode>("subflow");

const readBundles = computed(() => capabilityRegistry.filter((b) => b.access === "read"));
const writeBundles = computed(() =>
  capabilityRegistry.filter((b) => b.access === "write" && b.proactiveWrite),
);

// --- guardrail money helper (€ ↔ cents) ---
function eurosFromCents(cents: number | undefined): number | undefined {
  return cents == null ? undefined : Math.round(cents) / 100;
}
function setMaxCost(t: TriggerNode, euros: string): void {
  const v = parseFloat(euros);
  t.limits = { ...t.limits, max_cost_cents: isNaN(v) ? undefined : Math.round(v * 100) };
  persist();
}
function setLimit(t: TriggerNode, key: "timeout_seconds" | "max_iterations", raw: string): void {
  const v = parseInt(raw, 10);
  t.limits = { ...t.limits, [key]: isNaN(v) ? undefined : v };
  persist();
}

// --- predicate builder ---
function setPredValue(p: Predicate, raw: string): void {
  const numeric = raw.trim() !== "" && !isNaN(Number(raw));
  const numericOp = ["lt", "lte", "gt", "gte"].includes(p.op);
  p.value = numeric && numericOp ? Number(raw) : raw;
  persist();
}
function predValueStr(p: Predicate): string {
  return p.value == null ? "" : String(p.value);
}

// --- ia bundle grants ---
function toggleGrant(n: AiNode, key: string): void {
  n.grantedBundleRefs = n.grantedBundleRefs.includes(key)
    ? n.grantedBundleRefs.filter((k) => k !== key)
    : [...n.grantedBundleRefs, key];
  persist();
}

// --- condición cases ---
function addCase(n: CondicionNode): void {
  const i = n.cases.length + 1;
  n.cases = [...n.cases, { port: `case_${i}`, label: `Caso ${i}`, predicate: { field: "", op: "eq", value: "" } }];
  persist();
}
function removeCase(n: CondicionNode, port: string): void {
  n.cases = n.cases.filter((c) => c.port !== port);
  persist();
}

const FIELD_HINTS = ["supplier_id", "stock_level", "par_level", "order_qty", "deficit", "last_cost_cents"];
</script>

<template>
  <aside class="inspector">
    <!-- MULTI-SELECT: a notice; controls live in the action bar above the canvas -->
    <template v-if="multi">
      <header class="head">
        <span class="ic"><UIcon name="i-lucide-group" /></span>
        <h3>{{ selCount }} nodos seleccionados</h3>
      </header>
      <p class="hint">Usa la barra de acciones sobre el lienzo para alinear, distribuir, duplicar o eliminar.</p>
    </template>

    <!-- SINGLE NODE: its config -->
    <template v-else-if="node">
      <header class="head">
        <span class="ic"><UIcon :name="NODE_META[node.type].icon" /></span>
        <h3>{{ node.type === "ia" ? "🤖 IA" : NODE_META[node.type].label }}</h3>
        <UButton
          icon="i-lucide-trash-2"
          color="error"
          variant="ghost"
          size="xs"
          aria-label="Eliminar nodo"
          @click="vm.deleteNode(node.id)"
        />
      </header>

      <!-- TRIGGER: schedule + guardrails -->
      <section v-if="trigger" class="fields">
        <label class="fld">
          <span>Cadencia</span>
          <select v-model="trigger.schedule.cadence" @change="persist">
            <option value="manual">Manual</option>
            <option value="hourly">Cada hora</option>
            <option value="daily">Cada día</option>
            <option value="weekly">Cada semana</option>
          </select>
        </label>
        <label class="fld">
          <span>Hora</span>
          <input v-model="trigger.schedule.at" type="time" @change="persist" />
        </label>

        <div class="grp-title">Límites <span class="tag">se guardan, sin aplicar aún</span></div>
        <label class="fld">
          <span>Coste máx. / ejecución</span>
          <input
            :value="eurosFromCents(trigger.limits?.max_cost_cents)"
            type="number"
            step="0.01"
            min="0"
            @change="setMaxCost(trigger, ($event.target as HTMLInputElement).value)"
          />
        </label>
        <label class="fld">
          <span>Tiempo máx. (s)</span>
          <input
            :value="trigger.limits?.timeout_seconds"
            type="number"
            min="0"
            @change="setLimit(trigger, 'timeout_seconds', ($event.target as HTMLInputElement).value)"
          />
        </label>
        <label class="fld">
          <span>Iteraciones máx.</span>
          <input
            :value="trigger.limits?.max_iterations"
            type="number"
            min="1"
            @change="setLimit(trigger, 'max_iterations', ($event.target as HTMLInputElement).value)"
          />
        </label>
      </section>

      <!-- CAPABILITY: bundle + access -->
      <section v-else-if="cap" class="fields">
        <label class="fld">
          <span>Acceso</span>
          <select v-model="cap.access" @change="persist">
            <option value="read">Lectura</option>
            <option value="write">Escritura (propone)</option>
          </select>
        </label>
        <label class="fld">
          <span>Capacidad</span>
          <select v-model="cap.bundleRef" @change="persist">
            <option value="">— elegir —</option>
            <option
              v-for="b in cap.access === 'write' ? writeBundles : readBundles"
              :key="b.key"
              :value="b.key"
            >
              {{ b.label }}
            </option>
          </select>
        </label>
        <p class="hint">Solo las capacidades de escritura que pueden proponer (no auto-escribir) aparecen en modo escritura.</p>
      </section>

      <!-- 🤖 IA: prompt + granted bundles -->
      <section v-else-if="ai" class="fields">
        <label class="fld col">
          <span>Instrucciones</span>
          <textarea v-model="ai.prompt" rows="5" @change="persist" />
        </label>
        <div class="grp-title">Capacidades concedidas</div>
        <p class="hint">El agente solo podrá usar estas herramientas — nada fuera de aquí.</p>
        <label v-for="b in capabilityRegistry" :key="b.key" class="grant">
          <input
            type="checkbox"
            :checked="ai.grantedBundleRefs.includes(b.key)"
            @change="toggleGrant(ai, b.key)"
          />
          <span class="grant-lbl">{{ b.label }}</span>
          <span class="grant-tag" :class="b.access">{{ b.access === "write" ? "escribe" : "lee" }}</span>
        </label>
      </section>

      <!-- FILTRO: predicate -->
      <section v-else-if="filt" class="fields">
        <div class="grp-title">Condición</div>
        <div class="pred">
          <input v-model="filt.predicate.field" list="field-hints" placeholder="campo" @change="persist" />
          <select v-model="filt.predicate.op" @change="persist">
            <option v-for="op in PREDICATE_OPS" :key="op" :value="op">{{ op }}</option>
          </select>
          <input
            :value="predValueStr(filt.predicate)"
            placeholder="valor"
            @change="setPredValue(filt.predicate, ($event.target as HTMLInputElement).value)"
          />
        </div>
      </section>

      <!-- CONDICIÓN: N cases -->
      <section v-else-if="cond" class="fields">
        <div class="grp-title">
          Casos <UButton size="xs" variant="soft" icon="i-lucide-plus" @click="addCase(cond)">Añadir</UButton>
        </div>
        <div v-for="c in cond.cases" :key="c.port" class="case">
          <div class="case-head">
            <input v-model="c.label" class="case-lbl" placeholder="Etiqueta" @change="persist" />
            <UButton
              icon="i-lucide-x"
              color="neutral"
              variant="ghost"
              size="xs"
              aria-label="Quitar caso"
              @click="removeCase(cond, c.port)"
            />
          </div>
          <div class="pred">
            <input v-model="c.predicate.field" list="field-hints" placeholder="campo" @change="persist" />
            <select v-model="c.predicate.op" @change="persist">
              <option v-for="op in PREDICATE_OPS" :key="op" :value="op">{{ op }}</option>
            </select>
            <input
              :value="predValueStr(c.predicate)"
              placeholder="valor"
              @change="setPredValue(c.predicate, ($event.target as HTMLInputElement).value)"
            />
          </div>
        </div>
        <p class="hint">Los elementos sin caso van al puerto «por defecto».</p>
      </section>

      <!-- BUCLE -->
      <section v-else-if="loop" class="fields">
        <label class="fld">
          <span>Agrupar por</span>
          <input
            :value="loop.groupBy ?? ''"
            list="field-hints"
            placeholder="(por elemento)"
            @change="loop.groupBy = ($event.target as HTMLInputElement).value || undefined; persist()"
          />
        </label>
        <p class="hint">Con un campo, itera un grupo por cada valor distinto (p. ej. un pedido por proveedor).</p>
      </section>

      <!-- SALIDA -->
      <section v-else-if="salida" class="fields">
        <label class="fld">
          <span>Emite</span>
          <select v-model="salida.emit" @change="persist">
            <option value="proposal">Propuesta (revisable)</option>
            <option value="notification">Notificación</option>
          </select>
        </label>
      </section>

      <!-- SUBFLOW -->
      <section v-else-if="subflow" class="fields">
        <label class="fld">
          <span>Subflujo</span>
          <input v-model="subflow.flowRef" placeholder="id del flujo" @change="persist" />
        </label>
        <p class="hint">Se muestra como un nodo opaco con «Abrir». «Editar copia» = separar (fog).</p>
      </section>

      <section v-else class="fields">
        <p class="hint">Este nodo no tiene ajustes.</p>
      </section>
    </template>

    <!-- NOTHING SELECTED: the agent's own properties (same as ⚙ Ajustes) -->
    <template v-else>
      <header class="head">
        <span class="ic"><UIcon name="i-lucide-sliders-horizontal" /></span>
        <h3>Propiedades del agente</h3>
      </header>
      <AgentSettings :vm="vm" />
    </template>

    <datalist id="field-hints">
      <option v-for="f in FIELD_HINTS" :key="f" :value="f" />
    </datalist>
  </aside>
</template>

<style scoped>
.inspector {
  width: 300px;
  border-left: 1px solid var(--line);
  background: var(--panel);
  padding: 14px;
  overflow-y: auto;
  height: 100%;
}
.head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 14px;
}
.head h3 {
  flex: 1;
  font-size: 14px;
  font-weight: 750;
  color: var(--ink);
}
.ic {
  width: 26px;
  height: 26px;
  border-radius: 7px;
  display: grid;
  place-items: center;
  background: var(--panel-2);
  color: var(--ink);
}
.fields {
  display: flex;
  flex-direction: column;
  gap: 11px;
}
.fld {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  font-size: 12.5px;
  color: var(--muted);
  font-weight: 600;
}
.fld.col {
  flex-direction: column;
  align-items: stretch;
  gap: 5px;
}
.fld input,
.fld select,
.fld textarea,
.pred input,
.pred select,
.case-lbl {
  font-family: inherit;
  font-size: 13px;
  color: var(--ink);
  background: var(--panel-2);
  border: 1px solid var(--line-strong);
  border-radius: 8px;
  padding: 6px 8px;
}
.fld input,
.fld select {
  max-width: 150px;
}
.fld.col textarea {
  width: 100%;
  resize: vertical;
}
.grp-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  color: var(--faint);
  margin-top: 6px;
}
.tag {
  font-size: 9.5px;
  font-weight: 700;
  text-transform: none;
  letter-spacing: 0;
  background: var(--accent-soft);
  color: var(--accent);
  padding: 1px 6px;
  border-radius: 6px;
}
.hint {
  font-size: 11.5px;
  color: var(--muted);
  line-height: 1.4;
}
.pred {
  display: grid;
  grid-template-columns: 1fr 74px 1fr;
  gap: 5px;
}
.pred input,
.pred select {
  min-width: 0;
}
.grant {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: var(--ink);
  font-weight: 600;
}
.grant-lbl {
  flex: 1;
}
.grant-tag {
  font-size: 10px;
  font-weight: 800;
  padding: 1px 6px;
  border-radius: 6px;
}
.grant-tag.read {
  background: color-mix(in srgb, #3c79a0 18%, transparent);
  color: #3c79a0;
}
.grant-tag.write {
  background: var(--danger-soft);
  color: var(--danger);
}
.case {
  border: 1px solid var(--line);
  border-radius: 9px;
  padding: 8px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.case-head {
  display: flex;
  align-items: center;
  gap: 6px;
}
.case-lbl {
  flex: 1;
}
</style>
