<script setup lang="ts">
// «Colecciones» editor (ticket 02) — a type-appropriate control bound to a field's
// default value. Controlled: it renders `field.defaultValue` and emits `update`
// with the new value; the parent routes that through the SchemaRepository (or, for
// an uncommitted net-new draft, applies it locally). Shared by the system-field
// configurator and the custom-field editor.
import type { SchemaField } from "../model";

const props = defineProps<{ field: SchemaField }>();
const emit = defineEmits<{ (e: "update", value: unknown): void }>();

const asString = (): string => (props.field.defaultValue == null ? "" : String(props.field.defaultValue));
</script>

<template>
  <!-- boolean -->
  <select
    v-if="field.type === 'boolean'"
    class="dv"
    :value="String(Boolean(field.defaultValue))"
    @change="emit('update', ($event.target as HTMLSelectElement).value === 'true')"
  >
    <option value="false">No</option>
    <option value="true">Sí</option>
  </select>

  <!-- select -->
  <select
    v-else-if="field.type === 'select'"
    class="dv"
    :value="asString()"
    @change="emit('update', ($event.target as HTMLSelectElement).value || null)"
  >
    <option value="">(sin valor)</option>
    <option v-for="o in field.options" :key="o.value" :value="o.value">{{ o.label || o.value }}</option>
  </select>

  <!-- color -->
  <input
    v-else-if="field.type === 'color'"
    type="color"
    class="dv dv-color"
    :value="asString() || '#cccccc'"
    @input="emit('update', ($event.target as HTMLInputElement).value)"
  />

  <!-- number / money -->
  <input
    v-else-if="field.type === 'number' || field.type === 'money'"
    type="number"
    class="dv"
    :value="asString()"
    :placeholder="field.type === 'money' ? 'céntimos' : '—'"
    @change="emit('update', ($event.target as HTMLInputElement).value === '' ? null : Number(($event.target as HTMLInputElement).value))"
  />

  <!-- ref: can't pick a related row here -->
  <span v-else-if="field.type === 'ref'" class="dv dv-na">—</span>

  <!-- text / textarea -->
  <input
    v-else
    type="text"
    class="dv"
    :value="asString()"
    placeholder="—"
    @change="emit('update', ($event.target as HTMLInputElement).value || null)"
  />
</template>

<style scoped>
.dv {
  font: inherit; font-size: 13px; padding: 6px 9px; border: 1px solid var(--line); border-radius: 7px;
  background: var(--bg); color: inherit; width: 100%; min-width: 90px;
}
.dv:focus { outline: none; border-color: var(--accent); }
.dv-color { padding: 3px; height: 32px; width: 46px; min-width: 46px; cursor: pointer; }
.dv-na { display: inline-block; color: var(--faint); padding: 6px 2px; }
</style>
