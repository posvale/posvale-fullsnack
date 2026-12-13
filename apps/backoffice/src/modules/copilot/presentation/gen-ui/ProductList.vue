<script setup lang="ts">
// Renders a `product-list` ActionResult (ticket 04 §3): a count header + a
// compact row per product. Empty is a clean "no matches" state, not a blank.
import type { Product } from "../../../products/domain/model/product";
import type { ProductFilter } from "../../domain/action";
import { inject } from "vue";
import { productState } from "../../../products/domain/model/product";
import { euros, stateBadge } from "../../../products/presentation/labels";
import { CopilotRefsKey, fallbackRefs } from "./refs";

defineProps<{ products: Product[]; filter?: ProductFilter }>();
const refs = inject(CopilotRefsKey, fallbackRefs);
</script>

<template>
  <div class="plist">
    <div class="head">
      {{ products.length }}
      {{ products.length === 1 ? "producto" : "productos" }}
    </div>
    <div v-if="products.length === 0" class="empty">
      No hay productos que coincidan.
    </div>
    <ul v-else class="rows">
      <li v-for="p in products" :key="p.id" class="row">
        <span class="swatch" :style="{ background: p.button_color ?? 'var(--ui-border-accented)' }" />
        <span class="name">{{ p.name }}</span>
        <span class="cat">{{ refs.categoryName(p.category_id) }}</span>
        <span class="price">{{ euros(p.price_cents) }} €</span>
        <span class="pill" :class="stateBadge(productState(p)).kind">{{ stateBadge(productState(p)).label }}</span>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.plist {
  border: 1px solid var(--ui-border);
  border-radius: 0.6rem;
  background: var(--ui-bg-elevated);
  overflow: hidden;
}
.head {
  font-size: 0.72rem;
  font-weight: 650;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--ui-text-dimmed);
  padding: 0.45rem 0.7rem;
  border-bottom: 1px solid var(--ui-border);
  background: var(--ui-bg-muted);
}
.empty {
  padding: 0.9rem 0.7rem;
  text-align: center;
  font-size: 0.8rem;
  color: var(--ui-text-dimmed);
}
.rows {
  margin: 0;
  padding: 0;
  list-style: none;
  max-height: 15rem;
  overflow-y: auto;
}
.row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.4rem 0.7rem;
  border-bottom: 1px solid var(--ui-border);
  font-size: 0.8rem;
}
.row:last-child {
  border-bottom: none;
}
.swatch {
  width: 0.6rem;
  height: 0.6rem;
  border-radius: 0.2rem;
  flex: none;
}
.name {
  font-weight: 600;
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.cat {
  color: var(--ui-text-dimmed);
  font-size: 0.72rem;
}
.price {
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.pill {
  font-size: 0.64rem;
  font-weight: 650;
  padding: 0.05rem 0.35rem;
  border-radius: 999px;
  border: 1px solid var(--ui-border);
  color: var(--ui-text-muted);
}
.pill.on {
  color: var(--ui-primary);
  border-color: color-mix(in srgb, var(--ui-primary) 35%, var(--ui-border));
}
.pill.eightysix {
  color: var(--ui-error);
  border-color: color-mix(in srgb, var(--ui-error) 40%, var(--ui-border));
}
</style>
