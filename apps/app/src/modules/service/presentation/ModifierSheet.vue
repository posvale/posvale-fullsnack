<script setup lang="ts">
// The modifier sheet — the overlay a product with `mods` opens. Ports the proto's
// `#modOverlay` + `openModifiers` (sell-tender-terminal.html:392, 638). Radio
// groups are single-choice (default = first option), check groups multi-choice;
// the footer "Añadir" button shows the live price the view-model computes. All
// selection changes and the confirm/close are emitted upward — no local state.
import { euro } from "../../../lib/money";
import {
  formatOptionPrice,
  type ModGroup,
  type ModifierSelection,
  type Product,
} from "../../catalog/domain/model/product";

const props = defineProps<{
  product: Product | null;
  selection: ModifierSelection;
  price: number;
  /** Ticket 03: false while a format group is still unpicked — gates "Añadir". */
  canConfirm: boolean;
}>();

const emit = defineEmits<{
  setRadio: [groupId: string, optId: string];
  toggleCheck: [optId: string];
  confirm: [];
  close: [];
}>();

/** A format group (ticket 03) is a required single-select whose options price the
 * serving size — it forces an explicit tap, so it renders its per-option price
 * instead of a delta hint, and rings amber until chosen. */
function isFormat(group: ModGroup): boolean {
  return group.type === "radio" && group.format === true;
}

/** A format group with nothing picked yet — the state that blocks "Añadir". */
function isPending(group: ModGroup): boolean {
  return isFormat(group) && !props.selection.radio[group.id];
}

/** The right-side hint on an option. Format options show the **resulting price**
 * the line lands at ("3,00 €", "5,70 €") — the sizes differ materially, so the
 * operator sees the price at tap time. Ordinary radio factors show "40%", check
 * deltas "+2,00 €", and "" when nothing shifts the price. */
function optHint(group: ModGroup, optId: string): string {
  if (group.type === "radio") {
    const o = group.opts.find((x) => x.id === optId);
    if (!o) return "";
    if (isFormat(group) && props.product)
      return euro(formatOptionPrice(props.product, o));
    if (o.factor !== 1) return Math.round((o.factor - 1) * 100) + "%";
  } else {
    const o = group.opts.find((x) => x.id === optId);
    if (o && o.delta) return "+" + euro(o.delta);
  }
  return "";
}

function isPressed(group: ModGroup, optId: string): boolean {
  return group.type === "radio"
    ? props.selection.radio[group.id] === optId
    : Boolean(props.selection.checks[optId]);
}

function onOpt(group: ModGroup, optId: string): void {
  if (group.type === "radio") emit("setRadio", group.id, optId);
  else emit("toggleCheck", optId);
}
</script>

<template>
  <div
    class="overlay"
    :class="{ open: product }"
    @click.self="$emit('close')"
  >
    <div
      v-if="product"
      class="sheet"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modTitle"
    >
      <div class="sheet-head">
        <div>
          <h2 id="modTitle">{{ product.name }}</h2>
          <div class="sub">{{ euro(product.price) }} · IVA {{ product.tax }}%</div>
        </div>
        <button class="close" type="button" aria-label="Cerrar" @click="$emit('close')">
          ✕
        </button>
      </div>

      <div class="sheet-body">
        <div
          v-for="g in product.mods"
          :key="g.id"
          class="mod-group"
          :class="{ format: isFormat(g), pending: isPending(g) }"
        >
          <div class="mg-title">
            {{ g.name }}
            <span v-if="g.required" class="req">obligatorio</span>
            <span v-if="isPending(g)" class="must">· elige uno</span>
          </div>
          <div class="mod-opts">
            <button
              v-for="o in g.opts"
              :key="o.id"
              class="opt"
              :class="g.type"
              type="button"
              :aria-pressed="isPressed(g, o.id)"
              @click="onOpt(g, o.id)"
            >
              <span>{{ o.name }}</span>
              <span class="o-right">
                <span
                  v-if="optHint(g, o.id)"
                  class="num"
                  :class="{ 'fmt-price': isFormat(g) }"
                  >{{ optHint(g, o.id) }}</span
                >
                <span class="tick">✓</span>
              </span>
            </button>
          </div>
        </div>
      </div>

      <div class="modal-foot">
        <button class="btn btn-ghost" type="button" @click="$emit('close')">
          Cancelar
        </button>
        <button
          class="btn btn-cobrar"
          type="button"
          :disabled="!canConfirm"
          @click="$emit('confirm')"
        >
          <template v-if="canConfirm">
            <span>Añadir</span>
            <span class="amt num">{{ euro(price) }}</span>
          </template>
          <span v-else>Elige un formato</span>
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.overlay {
  position: fixed;
  inset: 0;
  background: color-mix(in srgb, #100e0b 55%, transparent);
  display: none;
  align-items: center;
  justify-content: center;
  padding: 20px;
  z-index: 40;
  backdrop-filter: blur(2px);
}
.overlay.open {
  display: flex;
  animation: fade 0.18s ease;
}
@keyframes fade {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}
.sheet {
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: 18px;
  box-shadow: var(--shadow);
  width: 100%;
  max-width: 460px;
  max-height: 92dvh;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  animation: rise 0.22s cubic-bezier(0.2, 0.7, 0.3, 1);
}
@keyframes rise {
  from {
    transform: translateY(10px);
    opacity: 0.6;
  }
  to {
    transform: none;
    opacity: 1;
  }
}
.sheet-head {
  padding: 16px 18px;
  border-bottom: 1px solid var(--line);
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.sheet-head h2 {
  margin: 0;
  font-size: 17px;
  font-weight: 800;
  letter-spacing: -0.01em;
}
.sheet-head .sub {
  font-size: 12px;
  color: var(--faint);
  margin-top: 2px;
}
.sheet-body {
  padding: 18px;
  overflow-y: auto;
}
.close {
  width: 34px;
  height: 34px;
  border-radius: 9px;
  border: 1px solid var(--line);
  background: var(--panel-2);
  cursor: pointer;
  font-size: 18px;
  color: var(--muted);
}

.mod-group {
  margin-bottom: 16px;
}
.mg-title {
  font-size: 12px;
  text-transform: uppercase;
  letter-spacing: 0.07em;
  color: var(--faint);
  margin-bottom: 8px;
  display: flex;
  gap: 8px;
}
.req {
  color: var(--accent);
}
/* Ticket 03: a format group must be tapped — mark it and ring it until it is. */
.mg-title .must {
  color: var(--warn);
  font-weight: 800;
}
.mod-opts {
  display: grid;
  gap: 8px;
}
.mod-group.format.pending .mod-opts {
  outline: 2px solid var(--warn);
  outline-offset: 6px;
  border-radius: 14px;
}
.opt {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 13px 14px;
  border-radius: 11px;
  border: 1px solid var(--line);
  background: var(--panel-2);
  cursor: pointer;
  font-size: 15px;
  font-weight: 600;
}
.opt:hover {
  border-color: var(--line-strong);
}
.opt[aria-pressed="true"] {
  border-color: var(--accent);
  background: var(--accent-soft);
}
.opt .o-right {
  display: flex;
  align-items: center;
  gap: 10px;
  color: var(--muted);
  font-size: 13px;
}
/* A format option shows its resulting PRICE (not a delta) — emphasise it. */
.opt .fmt-price {
  color: var(--ink);
  font-size: 15px;
  font-weight: 800;
}
.opt[aria-pressed="true"] .fmt-price {
  color: var(--accent);
}
.opt .tick {
  width: 20px;
  height: 20px;
  border-radius: 6px;
  border: 1.5px solid var(--line-strong);
  display: grid;
  place-items: center;
  color: var(--accent-ink);
  background: transparent;
  font-size: 13px;
}
.opt[aria-pressed="true"] .tick {
  background: var(--accent);
  border-color: var(--accent);
}
.opt.radio .tick {
  border-radius: 50%;
}

.modal-foot {
  padding: 14px 18px;
  border-top: 1px solid var(--line);
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 10px;
}
.btn {
  border: none;
  cursor: pointer;
  border-radius: 12px;
  font-weight: 750;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 9px;
}
.btn-ghost {
  background: var(--panel-2);
  color: var(--muted);
  border: 1px solid var(--line);
  padding: 14px;
  font-size: 14px;
}
.btn-ghost:hover {
  color: var(--ink);
  border-color: var(--line-strong);
}
.btn-cobrar {
  background: var(--accent);
  color: var(--accent-ink);
  padding: 14px 18px;
  font-size: 16px;
}
.btn-cobrar:hover {
  filter: brightness(1.04);
}
.btn-cobrar:disabled {
  background: var(--panel-2);
  color: var(--faint);
  border: 1px solid var(--line);
  cursor: not-allowed;
  filter: none;
}
.btn-cobrar .amt {
  margin-left: auto;
  font-weight: 850;
}
@media (prefers-reduced-motion: reduce) {
  .overlay.open,
  .sheet {
    animation: none;
  }
}
</style>
