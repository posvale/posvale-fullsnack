<script setup lang="ts">
// The product grid — the venta screen's middle column. Ports the proto's
// `.tiles` (sell-tender-terminal.html:140). 86'd tiles render dashed and
// unbuyable (the tap is still emitted so the view-model can toast); products with
// modifiers show the "Opciones" flag; a plain add plays the `.added` pop. The
// view-model decides what a tap means — this component only reports it.
import { ref } from "vue";
import { euro } from "../../../lib/money";
import type { Product } from "../../catalog/domain/model/product";

defineProps<{ products: Product[] }>();
const emit = defineEmits<{ tap: [product: Product] }>();

// Which tile is mid-pop. Cleared on animation end so the same tile can pop again.
const popped = ref<string | null>(null);

function onTap(p: Product): void {
  emit("tap", p);
  if (p.out || p.mods?.length) return;
  // Restart the animation even on a repeat tap: drop the class, then re-add next frame.
  popped.value = null;
  requestAnimationFrame(() => {
    popped.value = p.id;
  });
}
</script>

<template>
  <section class="tiles-wrap" aria-label="Productos">
    <div class="tiles">
      <button
        v-for="p in products"
        :key="p.id"
        class="tile"
        :class="{ out: p.out, added: popped === p.id }"
        type="button"
        :aria-disabled="p.out ? 'true' : undefined"
        @click="onTap(p)"
        @animationend="popped === p.id && (popped = null)"
      >
        <span v-if="p.out" class="t-flag flag-86">86 · Agotado</span>
        <span v-else-if="p.mods?.length" class="t-flag flag-mods">Opciones</span>
        <div class="t-name">{{ p.name }}</div>
        <div class="t-foot">
          <span class="t-price num">{{ euro(p.price) }}</span>
          <span class="t-tax">IVA {{ p.tax }}%</span>
        </div>
      </button>
    </div>
  </section>
</template>

<style scoped>
.tiles-wrap {
  padding: 16px;
  overflow-y: auto;
}
.tiles {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(158px, 1fr));
  gap: 12px;
}
.tile {
  position: relative;
  text-align: left;
  cursor: pointer;
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: var(--radius);
  padding: 14px 14px 12px;
  min-height: 104px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 10px;
  box-shadow: var(--tap);
  transition:
    transform 0.06s ease,
    border-color 0.12s ease;
}
.tile:hover {
  border-color: var(--line-strong);
}
.tile:active {
  transform: translateY(1px) scale(0.995);
}
.t-name {
  font-size: 15px;
  font-weight: 650;
  line-height: 1.25;
  letter-spacing: -0.01em;
}
.t-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.t-price {
  font-size: 15px;
  font-weight: 800;
  letter-spacing: -0.01em;
}
.t-tax {
  font-size: 11px;
  color: var(--faint);
}
.t-flag {
  position: absolute;
  top: 10px;
  right: 10px;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.06em;
  padding: 3px 6px;
  border-radius: 6px;
  text-transform: uppercase;
}
.flag-mods {
  background: var(--panel-2);
  color: var(--muted);
  border: 1px solid var(--line);
}
.tile.out {
  cursor: not-allowed;
  background: var(--panel-2);
  color: var(--faint);
  border-style: dashed;
}
.tile.out .t-name,
.tile.out .t-price {
  color: var(--faint);
}
.flag-86 {
  background: var(--danger-soft);
  color: var(--danger);
}
.tile.added {
  animation: pop 0.28s ease;
}
@keyframes pop {
  0% {
    box-shadow: 0 0 0 0 var(--accent-soft);
  }
  100% {
    box-shadow: var(--tap);
  }
}
@media (prefers-reduced-motion: reduce) {
  .tile.added {
    animation: none;
  }
}
</style>
