<script setup lang="ts">
// The discount sheet (ticket 05) — a reason-first form over a line OR the whole
// order. Owns its transient form state
// locally (mirroring CashMovementSheet) and hands the composed, frozen discount
// back on Aplicar — the supervisor gate + `discount` audit are the view's to run.
//
// Reason-first: the reason is picked FIRST and fixes the type (% or €) and the
// magnitude. A fixed reason applies as-is; a modifiable one reveals the shared
// Numpad to edit DOWN from the default (the ceiling). "Set price to X" (§4) is the
// line-scope + amount + modifiable case: the pad enters a target unit price and the
// discount is `(unit − target) × qty`. The sheet subsumes the reason picker for the
// discount kind — reasons ARE the presets.
import { computed, ref, watch } from "vue";
import { euro } from "../../../lib/money";
import {
  resolveDiscountCents,
  resolveDiscountMagnitude,
  setPriceToCents,
  type DiscountType,
} from "../../order/domain/model/discount";
import type { DiscountReason } from "../../reasons/domain/model/reason";
import Numpad from "../../operators/presentation/Numpad.vue";

/** The composed discount handed up on Aplicar — the frozen `Discount` shape. */
export interface DiscountDraft {
  type: DiscountType;
  value: number;
  reasonId: string;
  appliedCents: number;
}

const props = defineProps<{
  open: boolean;
  /** `line` carries a unit + qty (enables set-price); `order` reduces the total. */
  scope: "line" | "order";
  /** The gross the discount reduces: the line gross, or the order total. */
  gross: number;
  /** Line context — the header line + the set-price basis (line scope only). */
  lineName?: string;
  lineUnit?: number;
  lineQty?: number;
  /** The seeded discount reasons (kind=discount) — the presets the sheet lists. */
  reasons: DiscountReason[];
  /** Who authorized the act, for the header badge (T1 gate ran first). */
  authLabel: string;
  /** Whether this scope already carries a discount — reveals "Quitar descuento". */
  hasExisting: boolean;
}>();

const emit = defineEmits<{
  apply: [draft: DiscountDraft];
  clear: [];
  close: [];
}>();

// ---- transient form state (reset each open) --------------------------------
const reasonId = ref<string | null>(null);
/** The digit string the pad edits — a percent, or cents (amount / target price). */
const entry = ref("");

watch(
  () => props.open,
  (open) => {
    if (open) {
      reasonId.value = null;
      entry.value = "";
    }
  },
);

/** A "free amount" discount reason (amount + modifiable + no preset ceiling): on a
 * LINE it's the "set price to X" flow (§4); on the ORDER it has no meaning (the
 * domain's magnitude clamp caps it at its 0 default), so it's hidden there. */
function isFreeAmount(r: DiscountReason): boolean {
  return r.valueType === "amount" && r.modifiable && r.value === 0;
}

/** The reasons the sheet lists — the set-price/free-amount reason is line-only. */
const visibleReasons = computed(() =>
  props.reasons.filter((r) => props.scope === "line" || !isFreeAmount(r)),
);

const reason = computed(
  () => props.reasons.find((r) => r.id === reasonId.value) ?? null,
);

/** Pick a reason — seed the pad with its default (the ceiling) so the readout and
 * the preview agree; the operator edits DOWN from there. Set-price starts empty
 * (the default 0 is not a target price). */
function selectReason(r: DiscountReason): void {
  reasonId.value = r.id;
  const setPrice = props.scope === "line" && isFreeAmount(r);
  entry.value = r.modifiable && !setPrice && r.value > 0 ? String(r.value) : "";
}

/** Set-price mode: a line, on the free-amount reason (§4). The pad then enters a
 * NEW UNIT PRICE, not a discount magnitude. */
const isSetPrice = computed(
  () => props.scope === "line" && reason.value != null && isFreeAmount(reason.value),
);

/** Whether the magnitude pad shows — only a modifiable reason is adjustable. */
const showPad = computed(() => reason.value?.modifiable === true);

/** The resolved, frozen discount cents for the current form (always ≥ 0, ≤ gross). */
const appliedCents = computed<number>(() => {
  const r = reason.value;
  if (!r) return 0;
  if (isSetPrice.value) {
    const target = Number(entry.value || "0");
    return Math.max(
      0,
      Math.min(
        setPriceToCents(props.lineUnit ?? 0, props.lineQty ?? 0, target),
        props.gross,
      ),
    );
  }
  const magnitude = resolveDiscountMagnitude({
    modifiable: r.modifiable,
    defaultValue: r.value,
    requested: entry.value === "" ? undefined : Number(entry.value),
  });
  return resolveDiscountCents(props.gross, r.valueType, magnitude);
});

/** The `value` frozen on the discount (percent, or the amount cents). */
const draftValue = computed<number>(() => {
  const r = reason.value;
  if (!r) return 0;
  if (isSetPrice.value) return appliedCents.value; // an amount discount
  return resolveDiscountMagnitude({
    modifiable: r.modifiable,
    defaultValue: r.value,
    requested: entry.value === "" ? undefined : Number(entry.value),
  });
});

const netCents = computed(() => props.gross - appliedCents.value);

const canConfirm = computed(
  () => reason.value != null && appliedCents.value > 0,
);

/** The reason default rendered as its hint ("−20 %", "hasta −5,00 €", "importe"). */
function reasonHint(r: DiscountReason): string {
  if (props.scope === "line" && isFreeAmount(r)) return "fijar precio";
  if (r.value === 0) return "importe";
  const base = r.valueType === "percent" ? `${r.value} %` : euro(r.value);
  return r.modifiable ? `hasta −${base}` : `−${base}`;
}

/** The pad readout label + value for the selected reason. */
const padLabel = computed(() => {
  if (isSetPrice.value) return "Nuevo precio unitario";
  return reason.value?.valueType === "percent" ? "Porcentaje" : "Importe";
});
const padValue = computed(() => {
  if (reason.value?.valueType === "percent" && !isSetPrice.value) {
    return `${entry.value || "0"} %`;
  }
  return euro(Number(entry.value || "0"));
});
const padHint = computed(() => {
  const r = reason.value;
  if (!r) return "";
  if (isSetPrice.value) {
    return `Actual ${euro(props.lineUnit ?? 0)} · fija el nuevo precio por unidad`;
  }
  if (r.value > 0) {
    const base = r.valueType === "percent" ? `${r.value} %` : euro(r.value);
    return `Máximo −${base} — puedes bajarlo`;
  }
  return "";
});

const scopeLabel = computed(() =>
  props.scope === "line"
    ? `Línea · ${props.lineName} — ${props.lineQty}× ${euro(props.lineUnit ?? 0)} = ${euro(props.gross)}`
    : `Pedido · total ${euro(props.gross)}`,
);

function onConfirm(): void {
  const r = reason.value;
  if (!r || !canConfirm.value) return;
  emit("apply", {
    type: r.valueType,
    value: draftValue.value,
    reasonId: r.id,
    appliedCents: appliedCents.value,
  });
}
</script>

<template>
  <div v-if="open" class="modal-overlay" @click.self="emit('close')">
    <div class="card">
      <div class="card-head">
        <div>
          <h2>Descuento</h2>
          <div class="scope">{{ scopeLabel }}</div>
        </div>
        <button class="x" type="button" aria-label="Cerrar" @click="emit('close')">
          ✕
        </button>
      </div>
      <div class="badge">🔒 {{ authLabel }} · queda en auditoría</div>

      <div class="card-body">
        <div class="reasons">
          <button
            v-for="r in visibleReasons"
            :key="r.id"
            class="reason"
            type="button"
            :class="{ sel: reasonId === r.id }"
            @click="selectReason(r)"
          >
            <span class="r-lbl">{{ r.label }}</span>
            <span class="r-val num">{{ reasonHint(r) }}</span>
          </button>
        </div>

        <template v-if="showPad">
          <div class="readout">
            <span class="lbl">{{ padLabel }}</span>
            <span class="val">{{ padValue }}</span>
            <span v-if="padHint" class="hint">{{ padHint }}</span>
          </div>
          <Numpad
            :model-value="entry"
            :max-length="6"
            @update:model-value="entry = $event"
          />
        </template>

        <div v-if="reason" class="preview">
          <span class="p-lbl">Descuento −{{ euro(appliedCents) }}</span>
          <span class="p-net">
            <small class="num">{{ euro(gross) }}</small
            ><span class="num">{{ euro(netCents) }}</span>
          </span>
        </div>

        <div class="row-btns" :class="{ 'has-clear': hasExisting }">
          <button
            v-if="hasExisting"
            class="btn ghost"
            type="button"
            @click="emit('clear')"
          >
            Quitar descuento
          </button>
          <button class="btn" type="button" @click="emit('close')">Cancelar</button>
          <button
            class="btn primary"
            type="button"
            :disabled="!canConfirm"
            @click="onConfirm"
          >
            Aplicar descuento
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.modal-overlay {
  position: fixed;
  inset: 0;
  z-index: 200;
  display: grid;
  place-items: center;
  padding: 20px;
  background: color-mix(in srgb, var(--bg) 82%, transparent);
  backdrop-filter: blur(3px);
}
.card {
  width: 100%;
  max-width: 420px;
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: 20px;
  box-shadow: var(--shadow);
  overflow: hidden;
}
.card-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  padding: 18px 20px 8px;
}
.card-head h2 {
  margin: 0;
  font-size: 18px;
  font-weight: 800;
  letter-spacing: -0.01em;
}
.card-head .scope {
  margin-top: 3px;
  font-size: 12.5px;
  color: var(--muted);
}
.x {
  border: none;
  background: transparent;
  color: var(--muted);
  font-size: 16px;
  cursor: pointer;
  padding: 4px 8px;
  border-radius: 8px;
}
.x:hover {
  background: var(--panel-2);
  color: var(--ink);
}
.badge {
  display: block;
  margin: 0 20px;
  padding: 7px 11px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 700;
  color: var(--warn);
  background: var(--warn-soft);
  text-align: center;
}
.card-body {
  padding: 12px 20px 22px;
}
.reasons {
  display: flex;
  flex-direction: column;
  gap: 7px;
}
.reason {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 12px 14px;
  border-radius: 12px;
  border: 1px solid var(--line);
  background: var(--panel-2);
  cursor: pointer;
  text-align: left;
}
.reason:hover {
  border-color: var(--line-strong);
}
.reason.sel {
  border-color: var(--accent);
  background: var(--accent-soft);
}
.r-lbl {
  font-weight: 700;
  font-size: 14px;
}
.r-val {
  font-size: 12.5px;
  font-weight: 700;
  color: var(--muted);
}
.reason.sel .r-val {
  color: var(--accent);
}
.readout {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  margin: 14px 0 10px;
}
.readout .lbl {
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--faint);
}
.readout .val {
  font-size: 30px;
  font-weight: 850;
  letter-spacing: -0.02em;
  font-variant-numeric: tabular-nums;
  color: var(--ink);
}
.readout .hint {
  font-size: 11.5px;
  color: var(--faint);
}
.preview {
  margin-top: 14px;
  padding: 11px 14px;
  border-radius: 12px;
  background: var(--accent-soft);
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 13px;
}
.preview .p-lbl {
  color: var(--muted);
  font-weight: 650;
}
.preview .p-net {
  font-weight: 850;
  font-size: 16px;
  color: var(--accent);
}
.preview .p-net small {
  font-weight: 650;
  color: var(--faint);
  text-decoration: line-through;
  margin-right: 6px;
  font-size: 12px;
}
.row-btns {
  display: grid;
  grid-template-columns: 1fr 1.3fr;
  gap: 10px;
  margin-top: 16px;
}
.row-btns.has-clear {
  grid-template-columns: 1fr 1fr 1.3fr;
}
.btn {
  height: 50px;
  border-radius: 13px;
  border: 1px solid var(--line-strong);
  background: var(--panel-2);
  color: var(--ink);
  font-weight: 700;
  font-size: 15px;
  cursor: pointer;
}
.btn:hover {
  border-color: var(--muted);
}
.btn.ghost {
  color: var(--danger);
  border-color: color-mix(in srgb, var(--danger) 35%, var(--line));
}
.btn.ghost:hover {
  background: var(--danger-soft);
}
.btn.primary {
  background: var(--accent);
  color: var(--accent-ink);
  border-color: transparent;
}
.btn.primary:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
</style>
