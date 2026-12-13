<script setup lang="ts">
// Renders a single `product` ActionResult as an interactive card (ticket 04 §3):
// swatch + name, price, category / station / course, and the state badge. Not
// prose — a compact record card the manager can read at a glance.
import { computed, inject } from "vue";
import type { Product } from "../../../products/domain/model/product";
import { productState } from "../../../products/domain/model/product";
import { euros, courseLabel, stateBadge } from "../../../products/presentation/labels";
import { CopilotRefsKey, fallbackRefs } from "./refs";

const props = defineProps<{ product: Product }>();
const refs = inject(CopilotRefsKey, fallbackRefs);

const badge = computed(() => stateBadge(productState(props.product)));
</script>

<template>
  <div class="pcard">
    <span class="swatch" :style="{ background: product.button_color ?? 'var(--ui-border-accented)' }" />
    <div class="body">
      <div class="top">
        <span class="name">{{ product.name }}</span>
        <span class="price">{{ euros(product.price_cents) }} €</span>
      </div>
      <div class="meta">
        <span>{{ refs.categoryName(product.category_id) }}</span>
        <span class="dot">·</span>
        <span>{{ refs.stationName(product.station_id) }}</span>
        <span v-if="product.course" class="dot">·</span>
        <span v-if="product.course">{{ courseLabel(product.course) }}</span>
        <span class="pill" :class="badge.kind">{{ badge.label }}</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.pcard {
  display: flex;
  gap: 0.6rem;
  align-items: flex-start;
  padding: 0.6rem 0.7rem;
  border: 1px solid var(--ui-border);
  border-radius: 0.6rem;
  background: var(--ui-bg-elevated);
}
.swatch {
  width: 0.7rem;
  height: 0.7rem;
  border-radius: 0.25rem;
  margin-top: 0.2rem;
  flex: none;
}
.body {
  flex: 1;
  min-width: 0;
}
.top {
  display: flex;
  justify-content: space-between;
  gap: 0.5rem;
}
.name {
  font-weight: 650;
  font-size: 0.85rem;
}
.price {
  font-variant-numeric: tabular-nums;
  font-weight: 600;
  font-size: 0.85rem;
  white-space: nowrap;
}
.meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.3rem;
  margin-top: 0.2rem;
  font-size: 0.75rem;
  color: var(--ui-text-muted);
}
.dot {
  color: var(--ui-text-dimmed);
}
.pill {
  margin-left: auto;
  font-size: 0.68rem;
  font-weight: 650;
  padding: 0.08rem 0.4rem;
  border-radius: 999px;
  border: 1px solid var(--ui-border);
  color: var(--ui-text-muted);
}
.pill.on {
  color: var(--ui-primary);
  border-color: color-mix(in srgb, var(--ui-primary) 35%, var(--ui-border));
  background: color-mix(in srgb, var(--ui-primary) 10%, transparent);
}
.pill.eightysix {
  color: var(--ui-error);
  border-color: color-mix(in srgb, var(--ui-error) 40%, var(--ui-border));
  background: color-mix(in srgb, var(--ui-error) 10%, transparent);
}
</style>
