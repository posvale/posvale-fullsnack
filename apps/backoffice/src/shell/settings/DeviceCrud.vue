<script setup lang="ts">
// Settings-native CRUD for a flat device collection (wayfinder #34 Option C).
// A single `SettingsCard` lists the records as rows (name + one-line summary);
// «Editar» / «Añadir» open a compact form in a right-side slideover — the user
// never leaves the settings takeover. Schema-driven: every field, its control,
// and the row summary come from the `DeviceConfig`, so Terminales / Impresoras /
// Estaciones all reuse this one component. Persistence lives in the parent
// (Settings.vue owns the mock repos); we just emit `save` / `remove`.
import { reactive, ref, computed } from "vue";
import SettingsCard from "./SettingsCard.vue";
import type { DeviceConfig, DeviceField, DeviceOption } from "../../lib/device-settings";

/** Only `id` is known statically; other fields are read through the schema. */
type DeviceRecord = { id: string };

const props = defineProps<{
  config: DeviceConfig;
  items: DeviceRecord[];
  /** Runtime choices for FK selects (fields with no static `options`), by key. */
  fkOptions?: Record<string, DeviceOption[]>;
}>();

const emit = defineEmits<{
  save: [payload: { id: string | null; data: Record<string, unknown> }];
  remove: [id: string];
}>();

const open = ref(false);
const editingId = ref<string | null>(null);
// Dynamic form model — `any` values because fields are schema-driven, not typed.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const model = reactive<Record<string, any>>({});

function optionsFor(f: DeviceField): DeviceOption[] {
  return f.options ?? props.fkOptions?.[f.key] ?? [];
}

/** Resolve a stored field value to its display label (enum label or FK name). */
function label(key: string, value: unknown): string {
  const f = props.config.fields.find((x) => x.key === key);
  if (!f) return String(value ?? "");
  const opt = optionsFor(f).find((o) => o.value === value);
  return opt?.label ?? String(value ?? "");
}

function fieldOf(rec: DeviceRecord, key: string): unknown {
  return (rec as Record<string, unknown>)[key];
}

function load(source: Record<string, unknown>) {
  for (const f of props.config.fields) model[f.key] = source[f.key] ?? null;
}

function add() {
  editingId.value = null;
  load(props.config.blank());
  open.value = true;
}

function edit(rec: DeviceRecord) {
  editingId.value = rec.id;
  load(rec as Record<string, unknown>);
  open.value = true;
}

const isEmpty = (v: unknown) => v == null || v === "";

// Required = every field except those flagged optional.
const canSave = computed(() => props.config.fields.every((f) => f.optional || !isEmpty(model[f.key])));

function save() {
  if (!canSave.value) return;
  const data: Record<string, unknown> = {};
  for (const f of props.config.fields) {
    const v = model[f.key];
    data[f.key] = f.optional && isEmpty(v) ? null : v;
  }
  emit("save", { id: editingId.value, data });
  open.value = false;
}

function removeCurrent() {
  if (editingId.value) emit("remove", editingId.value);
  open.value = false;
}
</script>

<template>
  <SettingsCard>
    <button v-for="rec in items" :key="rec.id" type="button" class="dev-row" @click="edit(rec)">
      <span class="dev-main">
        <b>{{ fieldOf(rec, "name") }}</b>
        <span class="dev-sum">{{ config.summary(rec as Record<string, unknown>, label) }}</span>
      </span>
      <UIcon name="i-lucide-pencil" class="dev-edit" />
    </button>

    <p v-if="!items.length" class="dev-empty">{{ config.emptyText }}</p>

    <button type="button" class="dev-add" @click="add">
      <UIcon name="i-lucide-plus" class="dev-add-ic" />
      {{ config.addLabel }}
    </button>
  </SettingsCard>

  <USlideover v-model:open="open" :title="editingId ? config.editLabel : config.addLabel">
    <template #body>
      <div class="form">
        <div v-for="f in config.fields" :key="f.key" class="field">
          <label class="f-label">{{ f.label }}</label>
          <UInput v-if="f.type === 'text'" v-model="model[f.key]" :placeholder="f.placeholder" />
          <UInputNumber v-else-if="f.type === 'number'" v-model="model[f.key]" :min="f.min" />
          <USelect
            v-else
            v-model="model[f.key]"
            :items="optionsFor(f)"
            value-key="value"
            class="w-full"
          />
          <p v-if="f.description" class="f-desc">{{ f.description }}</p>
        </div>
      </div>
    </template>

    <template #footer>
      <div class="foot">
        <UButton
          v-if="editingId"
          color="error"
          variant="ghost"
          icon="i-lucide-trash-2"
          label="Eliminar"
          @click="removeCurrent"
        />
        <div class="foot-spacer" />
        <UButton color="neutral" variant="ghost" label="Cancelar" @click="open = false" />
        <UButton color="primary" label="Guardar" :disabled="!canSave" @click="save" />
      </div>
    </template>
  </USlideover>
</template>

<style scoped>
.dev-row {
  display: flex;
  align-items: center;
  gap: 14px;
  width: 100%;
  padding: 13px 18px;
  border: none;
  border-top: 1px solid var(--ui-border-muted);
  background: none;
  font: inherit;
  text-align: left;
  cursor: pointer;
  color: inherit;
}
.dev-row:first-child {
  border-top: none;
}
.dev-row:hover {
  background: var(--ui-bg-muted);
}
.dev-main {
  flex: 1;
  min-width: 0;
}
.dev-main b {
  display: block;
  color: var(--ui-text-highlighted);
  font-weight: 550;
  font-size: 13.5px;
}
.dev-sum {
  display: block;
  color: var(--ui-text-muted);
  font-size: 12.5px;
  margin-top: 1px;
}
.dev-edit {
  width: 16px;
  height: 16px;
  flex: none;
  color: var(--ui-text-dimmed);
}
.dev-empty {
  padding: 18px;
  color: var(--ui-text-muted);
  font-size: 13px;
}
.dev-add {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 12px 18px;
  border: none;
  border-top: 1px solid var(--ui-border-muted);
  background: none;
  font: inherit;
  font-size: 13.5px;
  font-weight: 550;
  color: var(--ui-primary);
  cursor: pointer;
  text-align: left;
}
.dev-add:hover {
  background: var(--ui-bg-muted);
}
.dev-add-ic {
  width: 16px;
  height: 16px;
  flex: none;
}
.form {
  display: flex;
  flex-direction: column;
  gap: 18px;
}
.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.f-label {
  font-size: 13px;
  font-weight: 600;
  color: var(--ui-text-highlighted);
}
.f-desc {
  font-size: 12px;
  color: var(--ui-text-muted);
}
.foot {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
}
.foot-spacer {
  flex: 1;
}
</style>
