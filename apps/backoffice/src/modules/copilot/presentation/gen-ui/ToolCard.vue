<script setup lang="ts">
// The kind → Vue component REGISTRY (ticket 04 §3 / ticket 05): a real map from an
// ActionResult's discriminant to its card, rendered via <component :is>. Adding a
// result kind = one registry entry + one binding case. `bulk-preview` normally
// renders through the gate entry (with approve/cancel); here it renders read-only,
// so a preview surfaced outside a gate still shows its resolved effect.
import { computed, type Component } from "vue";
import type { ActionResult } from "../../domain/action";
import ProductCard from "./ProductCard.vue";
import ProductList from "./ProductList.vue";
import BulkPreview from "./BulkPreview.vue";
import BulkResult from "./BulkResult.vue";
import ErrorCard from "./ErrorCard.vue";

const props = defineProps<{ result: ActionResult }>();

const REGISTRY: Record<ActionResult["kind"], Component> = {
  product: ProductCard,
  "product-list": ProductList,
  "bulk-preview": BulkPreview,
  "bulk-result": BulkResult,
  error: ErrorCard,
  // Domain-neutral results belong to the agents-platform interpreter, not the
  // interactive copilot — they never reach this registry. Mapped to ErrorCard so
  // the type stays total and any accidental surfacing degrades visibly, not blank.
  records: ErrorCard,
  "write-preview": ErrorCard,
  "write-result": ErrorCard,
};

const component = computed<Component>(() => REGISTRY[props.result.kind]);

/** Project the result onto its card's props (exhaustive over every kind). */
const bindings = computed<Record<string, unknown>>(() => {
  const r = props.result;
  switch (r.kind) {
    case "product":
      return { product: r.product };
    case "product-list":
      return { products: r.products, filter: r.filter };
    case "bulk-preview":
      return { op: r.op, rows: r.rows, decided: "approve" };
    case "bulk-result":
      return { op: r.op, affected: r.affected, rows: r.rows };
    case "error":
      return { error: r.error };
    case "records":
    case "write-preview":
    case "write-result":
      return {
        error: {
          kind: "unknown",
          message: `Resultado no soportado en el copiloto: ${r.kind}.`,
          retryable: false,
        },
      };
  }
  return {};
});
</script>

<template>
  <component :is="component" v-bind="bindings" />
</template>
