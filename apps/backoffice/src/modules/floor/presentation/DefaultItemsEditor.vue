<script setup lang="ts">
// A small, reusable list editor for a `default_items` line (cubiertos / couvert):
// the products auto-added to every ticket opened in a zone or on a table (HioPOS
// "artículo por defecto", ticket 08 model / ticket 10 editor). Purely
// presentational — it holds no domain state: it renders the items it is given and
// emits the manager's intent (add / toggle per-guest / remove) for the floor
// view-model to persist through `floorRepository`. Reused by both the zone panel
// and the single-table inspector, so the two levels read and behave identically.
import { computed } from "vue";
import type { DefaultItem } from "../domain/model/floor";

const props = defineProps<{
  items: DefaultItem[];
  /** Every product, for the add picker and to resolve a line's name. */
  options: { id: string; name: string }[];
}>();

const emit = defineEmits<{
  (e: "add", productId: string): void;
  (e: "toggle-guest", index: number, value: boolean): void;
  (e: "remove", index: number): void;
}>();

/** Products not already on the line — the add picker only offers new ones. */
const available = computed(() =>
  props.options.filter((o) => !props.items.some((d) => d.product_id === o.id)),
);

function nameOf(productId: string): string {
  return props.options.find((o) => o.id === productId)?.name ?? "Producto";
}

function onAdd(e: Event): void {
  const select = e.target as HTMLSelectElement;
  const id = select.value;
  select.value = ""; // reset back to the placeholder so the same product re-adds
  if (id) emit("add", id);
}
</script>

<template>
  <div class="di-editor">
    <ul v-if="items.length" class="di-list">
      <li v-for="(item, i) in items" :key="item.product_id" class="di-row">
        <span class="di-name">{{ nameOf(item.product_id) }}</span>
        <button
          class="di-guest"
          type="button"
          role="switch"
          :aria-checked="item.per_guest"
          :title="item.per_guest ? 'Uno por comensal' : 'Uno por mesa'"
          @click="emit('toggle-guest', i, !item.per_guest)"
        >
          {{ item.per_guest ? "por comensal" : "por mesa" }}
        </button>
        <button class="di-remove" type="button" title="Quitar" @click="emit('remove', i)">
          ✕
        </button>
      </li>
    </ul>
    <p v-else class="di-empty">Sin líneas por defecto.</p>

    <select class="di-add" :disabled="available.length === 0" @change="onAdd">
      <option value="" disabled selected hidden>
        {{ available.length ? "+ Añadir artículo" : "Todos añadidos" }}
      </option>
      <option v-for="o in available" :key="o.id" :value="o.id">{{ o.name }}</option>
    </select>
  </div>
</template>

<style scoped>
.di-editor {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.di-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.di-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 8px 6px 10px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--panel-2);
}

.di-name {
  flex: 1;
  min-width: 0;
  font-size: 13px;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.di-guest {
  flex: none;
  border: 1px solid var(--line-strong);
  background: var(--panel);
  color: var(--muted);
  border-radius: 999px;
  padding: 3px 9px;
  font-size: 11px;
  font-weight: 700;
  font-family: inherit;
  cursor: pointer;
}

.di-guest[aria-checked="true"] {
  border-color: var(--accent);
  background: var(--accent-soft);
  color: var(--accent);
}

.di-remove {
  flex: none;
  width: 24px;
  height: 24px;
  border: none;
  background: transparent;
  border-radius: 6px;
  color: var(--faint);
  cursor: pointer;
  font-size: 12px;
  font-family: inherit;
}

.di-remove:hover {
  background: var(--danger-soft);
  color: var(--danger);
}

.di-empty {
  margin: 0;
  font-size: 12px;
  color: var(--faint);
}

.di-add {
  border: 1px dashed var(--line-strong);
  background: var(--panel-2);
  border-radius: 8px;
  padding: 9px 11px;
  outline: none;
  width: 100%;
  font-family: inherit;
  font-size: 13px;
  font-weight: 650;
  color: var(--muted);
  cursor: pointer;
}

.di-add:focus {
  border-color: var(--accent);
  box-shadow: 0 0 0 3px var(--accent-soft);
}

.di-add:disabled {
  opacity: 0.5;
  cursor: default;
}
</style>
