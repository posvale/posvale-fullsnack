<script setup lang="ts">
// The gated confirm card (ticket 04 §5, ticket 03) — a FIRST-CLASS approve/cancel
// surface, not a generic prompt. It renders the RESOLVED effect the write will
// commit: for `reprice`, old→new price per product; for `86`/`un86`, the resolved
// set. Once decided it locks and shows the outcome ("cancelado — sin cambios" on
// reject, ticket 05 §4).
import { computed } from "vue";
import type { BulkOp, ResolvedRow } from "../../domain/resolve-bulk";
import { euros } from "../../../products/presentation/labels";

const props = defineProps<{
  op: BulkOp;
  rows: ResolvedRow[];
  decided?: "approve" | "reject";
}>();
const emit = defineEmits<{ approve: []; reject: [] }>();

const verb = computed(() =>
  props.op === "reprice"
    ? "Cambiar el precio"
    : props.op === "86"
      ? "Marcar 86"
      : "Quitar el 86",
);
const empty = computed(() => props.rows.length === 0);
</script>

<template>
  <div class="preview" :class="{ decided: decided != null }">
    <div class="head">
      <UIcon name="i-lucide-shield-alert" class="ic" />
      <span class="title">Confirmar operación</span>
      <span class="count">{{ rows.length }} {{ rows.length === 1 ? "producto" : "productos" }}</span>
    </div>

    <div v-if="empty" class="empty">
      Ningún producto coincide con el selector — no hay nada que cambiar.
    </div>
    <ul v-else class="rows">
      <li v-for="r in rows" :key="r.id" class="row">
        <span class="name">{{ r.name }}</span>
        <template v-if="op === 'reprice' && r.old_price_cents != null && r.new_price_cents != null">
          <span class="old">{{ euros(r.old_price_cents) }} €</span>
          <UIcon name="i-lucide-arrow-right" class="arrow" />
          <span class="new">{{ euros(r.new_price_cents) }} €</span>
        </template>
      </li>
    </ul>

    <div v-if="decided == null" class="actions">
      <UButton size="xs" color="neutral" variant="ghost" label="Cancelar" @click="emit('reject')" />
      <UButton
        size="xs"
        :color="op === '86' ? 'error' : 'primary'"
        :disabled="empty"
        :label="empty ? 'Nada que aplicar' : verb"
        @click="emit('approve')"
      />
    </div>
    <div v-else class="status" :class="decided">
      <UIcon :name="decided === 'approve' ? 'i-lucide-check' : 'i-lucide-x'" />
      {{ decided === "approve" ? "Aplicado" : "Cancelado — sin cambios" }}
    </div>
  </div>
</template>

<style scoped>
.preview {
  border: 1px solid color-mix(in srgb, var(--ui-warning) 35%, var(--ui-border));
  border-radius: 0.6rem;
  background: color-mix(in srgb, var(--ui-warning) 5%, var(--ui-bg-elevated));
  overflow: hidden;
}
.preview.decided {
  border-color: var(--ui-border);
  background: var(--ui-bg-elevated);
}
.head {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.5rem 0.7rem;
  border-bottom: 1px solid var(--ui-border);
}
.ic {
  color: var(--ui-warning);
}
.title {
  font-weight: 650;
  font-size: 0.82rem;
}
.count {
  margin-left: auto;
  font-size: 0.72rem;
  color: var(--ui-text-dimmed);
}
.empty {
  padding: 0.8rem 0.7rem;
  font-size: 0.8rem;
  color: var(--ui-text-dimmed);
}
.rows {
  margin: 0;
  padding: 0.3rem 0;
  list-style: none;
  max-height: 13rem;
  overflow-y: auto;
}
.row {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.3rem 0.7rem;
  font-size: 0.8rem;
}
.name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.old {
  color: var(--ui-text-dimmed);
  text-decoration: line-through;
  font-variant-numeric: tabular-nums;
}
.arrow {
  color: var(--ui-text-dimmed);
  font-size: 0.8rem;
}
.new {
  font-weight: 650;
  font-variant-numeric: tabular-nums;
}
.actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.4rem;
  padding: 0.5rem 0.7rem;
  border-top: 1px solid var(--ui-border);
}
.status {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.5rem 0.7rem;
  border-top: 1px solid var(--ui-border);
  font-size: 0.78rem;
  font-weight: 600;
}
.status.approve {
  color: var(--ui-primary);
}
.status.reject {
  color: var(--ui-text-muted);
}
</style>
