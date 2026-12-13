<script setup lang="ts">
// The generic field list for a create/edit modal — one <input>/<select> per
// CrudField, mutating the passed `draft` in place. Shared by the top-level screen
// and the master-detail child editor so both render fields the same way. `money`
// fields edit a euros text buffer while the draft keeps integer cents.
import { onMounted, reactive } from "vue";
import { centsToEuros, eurosToCents } from "./money";
import type { CrudField } from "./types";

const props = withDefaults(
  defineProps<{
    fields: CrudField[];
    draft: Record<string, unknown>;
    errors: Record<string, string>;
    /** Choices for a `ref` field — resolved by the host from a related collection. */
    refOptions: (ref: string) => { value: string; label: string }[];
    /** Input id prefix — distinct per modal so the parent and child forms don't
     *  collide on `id`/`for` when both are open. */
    idPrefix?: string;
    /** Render every control disabled — for a read-only collection (a view). */
    readonly?: boolean;
  }>(),
  { idPrefix: "f", readonly: false },
);

// Per-money-field euros buffer, seeded once from the draft's cents. Remounts with
// the modal (v-if), so each open reseeds from the row being edited.
const money = reactive<Record<string, string>>({});
onMounted(() => {
  for (const f of props.fields) {
    if (f.type === "money") money[f.key] = centsToEuros(Number(props.draft[f.key] ?? 0));
  }
});

function onMoney(f: CrudField): void {
  props.draft[f.key] = eurosToCents(money[f.key] ?? "");
}
</script>

<template>
  <div v-for="f in fields" :key="f.key" class="field">
    <label v-if="f.type !== 'boolean'" :for="`${props.idPrefix}-${f.key}`">
      {{ f.label }}<span v-if="f.required" class="req">*</span>
    </label>

    <input
      v-if="f.type === 'text'"
      :id="`${props.idPrefix}-${f.key}`"
      v-model="draft[f.key] as string"
      type="text"
      :placeholder="f.placeholder"
      :disabled="readonly"
      :class="{ bad: errors[f.key] }"
    />
    <input
      v-else-if="f.type === 'number'"
      :id="`${props.idPrefix}-${f.key}`"
      v-model.number="draft[f.key] as number"
      type="number"
      :min="f.min"
      :disabled="readonly"
      :class="{ bad: errors[f.key] }"
    />
    <div v-else-if="f.type === 'money'" class="money-wrap">
      <input
        :id="`${props.idPrefix}-${f.key}`"
        v-model="money[f.key]"
        type="text"
        inputmode="decimal"
        :placeholder="f.placeholder ?? '0,00'"
        :disabled="readonly"
        :class="{ bad: errors[f.key] }"
        @input="onMoney(f)"
      />
      <span class="money-unit">€</span>
    </div>
    <input
      v-else-if="f.type === 'color'"
      :id="`${props.idPrefix}-${f.key}`"
      v-model="draft[f.key] as string"
      type="color"
      :disabled="readonly"
      class="color-input"
    />
    <select
      v-else-if="f.type === 'select'"
      :id="`${props.idPrefix}-${f.key}`"
      v-model="draft[f.key] as string"
      :disabled="readonly"
      :class="{ bad: errors[f.key] }"
    >
      <option v-for="o in f.options" :key="o.value" :value="o.value">{{ o.label }}</option>
    </select>
    <select
      v-else-if="f.type === 'ref'"
      :id="`${props.idPrefix}-${f.key}`"
      v-model="draft[f.key] as string"
      :disabled="readonly"
      :class="{ bad: errors[f.key] }"
    >
      <option value="" disabled>Selecciona…</option>
      <option v-for="o in refOptions(f.ref!)" :key="o.value" :value="o.value">{{ o.label }}</option>
    </select>
    <label v-else-if="f.type === 'boolean'" class="check">
      <input :id="`${props.idPrefix}-${f.key}`" v-model="draft[f.key] as boolean" type="checkbox" :disabled="readonly" />
      <span>{{ f.label }}</span>
    </label>

    <div v-if="errors[f.key]" class="err">{{ errors[f.key] }}</div>
    <div v-else-if="f.hint" class="hint">{{ f.hint }}</div>
  </div>
</template>

<style scoped>
.field {
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.field label {
  font-size: 12px;
  font-weight: 650;
  color: var(--muted);
}
.field .req {
  color: var(--danger);
  margin-left: 2px;
}
.field input[type="text"],
.field input[type="number"],
.field select {
  font: inherit;
  font-size: 14px;
  padding: 9px 11px;
  border-radius: 0;
  border: 1px solid var(--line);
  background: var(--bg);
  color: inherit;
  width: 100%;
}
.field input:focus,
.field select:focus {
  outline: none;
  border-color: var(--accent);
}
.field input.bad,
.field select.bad {
  border-color: var(--danger);
}
.field input:disabled,
.field select:disabled {
  background: var(--panel-2);
  color: var(--muted);
  cursor: default;
}
.money-wrap {
  position: relative;
  display: flex;
  align-items: center;
}
.money-wrap input {
  padding-right: 26px;
}
.money-unit {
  position: absolute;
  right: 11px;
  color: var(--faint);
  font-size: 14px;
  pointer-events: none;
}
.field .color-input {
  width: 52px;
  height: 34px;
  padding: 3px;
  border-radius: 0;
  border: 1px solid var(--line);
  background: var(--bg);
  cursor: pointer;
}
.field .check {
  flex-direction: row;
  align-items: center;
  gap: 8px;
  color: inherit;
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
}
.field .check input {
  width: 16px;
  height: 16px;
}
.field .hint {
  font-size: 12px;
  color: var(--faint);
}
.field .err {
  font-size: 12px;
  color: var(--danger);
}
</style>
