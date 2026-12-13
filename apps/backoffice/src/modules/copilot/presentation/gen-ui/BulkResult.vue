<script setup lang="ts">
// Renders a `bulk-result` ActionResult (ticket 04 §3) — the post-commit
// confirmation. A short "86'd 7 productos" line reads better than re-dumping the
// list; a disclosure reveals which products if the manager wants to check.
import { computed, ref } from "vue";
import type { BulkOp, ResolvedRow } from "../../domain/resolve-bulk";
import { euros } from "../../../products/presentation/labels";

const props = defineProps<{ op: BulkOp; affected: number; rows: ResolvedRow[] }>();

const open = ref(false);
const summary = computed(() => {
  const n = props.affected;
  const noun = n === 1 ? "producto" : "productos";
  if (props.op === "reprice") return `Precio actualizado en ${n} ${noun}`;
  if (props.op === "86") return `${n} ${noun} marcados como 86`;
  return `86 retirado de ${n} ${noun}`;
});
</script>

<template>
  <div class="bresult">
    <button type="button" class="head" @click="open = !open">
      <span class="ic"><UIcon name="i-lucide-check-circle-2" /></span>
      <span class="summary">{{ summary }}</span>
      <UIcon
        v-if="rows.length"
        :name="open ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'"
        class="chev"
      />
    </button>
    <ul v-if="open && rows.length" class="rows">
      <li v-for="r in rows" :key="r.id" class="row">
        <span class="name">{{ r.name }}</span>
        <span v-if="op === 'reprice' && r.new_price_cents != null" class="new">
          {{ euros(r.new_price_cents) }} €
        </span>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.bresult {
  border: 1px solid color-mix(in srgb, var(--ui-primary) 30%, var(--ui-border));
  border-radius: 0.6rem;
  background: color-mix(in srgb, var(--ui-primary) 6%, var(--ui-bg-elevated));
  overflow: hidden;
}
.head {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  width: 100%;
  padding: 0.55rem 0.7rem;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
  text-align: start;
}
.ic {
  color: var(--ui-primary);
  display: grid;
  place-items: center;
}
.summary {
  font-weight: 600;
  font-size: 0.82rem;
  flex: 1;
}
.chev {
  color: var(--ui-text-dimmed);
}
.rows {
  margin: 0;
  padding: 0.2rem 0;
  list-style: none;
  border-top: 1px solid var(--ui-border);
  max-height: 12rem;
  overflow-y: auto;
}
.row {
  display: flex;
  gap: 0.5rem;
  padding: 0.25rem 0.7rem;
  font-size: 0.78rem;
}
.name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.new {
  font-variant-numeric: tabular-nums;
  font-weight: 600;
}
</style>
