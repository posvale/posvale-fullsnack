<script setup lang="ts">
// The Tarifas screen (ticket 08, HioPOS lesson #3 "price by tariff") — a bespoke
// master/detail editor: named tariffs on the left, and for the selected one a
// per-product price matrix on the right (base PVP + an editable override; blank =
// keeps base). Bespoke because the generic CRUD `children` can't host a product
// `ref` picker without touching CrudScreen (ticket 09). Warm-neutral AdminShell
// tokens + scoped CSS, matching the products list. Reads products through the
// same repository the product sheet writes, so the matrix never drifts.
//
// Beyond one-by-one editing (ticket 08 follow-up): a filter (all / re-priced /
// base), row selection, and a "build your own price change" modal that applies a
// calculation (−%, +%, ± €, fijar €, with rounding) to the selected products.
import { computed, onMounted, reactive, ref } from "vue";
import {
  useTariffEditor,
  type MatrixFilter,
  type PriceRow,
} from "./view-models/useTariffEditor";
import { centsToEuros, eurosToCents } from "../../../crud/money";
import type { PriceChange, PriceOp, RoundMode } from "../domain/price-change";
import ScreenPanel from "../../../shell/ScreenPanel.vue";

const vm = useTariffEditor();

onMounted(() => vm.load());

function commitOverride(productId: string, raw: string): void {
  const text = raw.trim();
  vm.setOverride(productId, text === "" ? null : eurosToCents(text));
}

const FILTERS: { key: MatrixFilter; label: string }[] = [
  { key: "all", label: "Todos" },
  { key: "overridden", label: "Con precio propio" },
  { key: "base", label: "Precio base" },
];

const OPS: { key: PriceOp; label: string; unit: "%" | "€" }[] = [
  { key: "discount_pct", label: "Descuento", unit: "%" },
  { key: "increase_pct", label: "Incremento", unit: "%" },
  { key: "delta_fixed", label: "Sumar / restar importe", unit: "€" },
  { key: "set_fixed", label: "Fijar precio", unit: "€" },
];

const ROUNDS: { key: RoundMode; label: string }[] = [
  { key: "none", label: "Sin redondeo" },
  { key: "nearest_05", label: "A 0,05 €" },
  { key: "nearest_10", label: "A 0,10 €" },
  { key: "nearest_50", label: "A 0,50 €" },
  { key: "nearest_100", label: "A 1,00 €" },
  { key: "end_95", label: "Terminar en ,95" },
  { key: "end_99", label: "Terminar en ,99" },
];

// ---- the "aplicar cálculo" modal ----
const showCalc = ref(false);
const form = reactive({
  op: "discount_pct" as PriceOp,
  amount: "",
  basis: "base" as PriceChange["basis"],
  round: "none" as RoundMode,
});

const currentUnit = computed(
  () => OPS.find((o) => o.key === form.op)?.unit ?? "%",
);

// The spec the modal builds — amount is a percentage for `*_pct`, cents for the
// fixed ops (the euros the user typed, converted).
const spec = computed<PriceChange>(() => ({
  op: form.op,
  amount:
    currentUnit.value === "%"
      ? Number(form.amount.replace(",", ".")) || 0
      : eurosToCents(form.amount),
  basis: form.basis,
  round: form.round,
}));

function openCalc(): void {
  form.amount = "";
  form.op = "discount_pct";
  form.basis = "base";
  form.round = "none";
  showCalc.value = true;
}
function closeCalc(): void {
  showCalc.value = false;
}
async function applyCalc(): Promise<void> {
  await vm.applyChange(spec.value);
  closeCalc();
}

/** The price a change starts from for one row, per the chosen basis — the "from"
 *  value in the preview. */
function startFor(row: PriceRow): number {
  return form.basis === "current" ? row.overrideCents ?? row.baseCents : row.baseCents;
}
</script>

<template>
  <ScreenPanel title="Tarifas">
    <section class="tarifas">
    <p class="page-sub">
      Listas de precios por contexto (sala/mesa). El precio base vive en cada
      producto; una tarifa solo cambia lo que difiere.
    </p>

    <p v-if="vm.error.value" class="banner err">{{ vm.error.value }}</p>
    <p v-else-if="vm.saveError.value" class="banner err">{{ vm.saveError.value }}</p>

    <div class="split">
      <!-- master: the tariff list -->
      <aside class="master">
        <div class="master-head">
          <button class="btn btn-primary sm" @click="vm.createTariff()">
            + Nueva tarifa
          </button>
        </div>
        <ul class="tlist">
          <li v-for="t in vm.tariffs.value" :key="t.id">
            <button
              class="trow"
              :aria-current="vm.selectedId.value === t.id"
              @click="vm.select(t.id)"
            >
              <span class="t-name">{{ t.name }}</span>
              <span class="t-count">{{ vm.overrideCount(t.id) }}</span>
            </button>
          </li>
          <li v-if="!vm.loading.value && vm.tariffs.value.length === 0" class="empty">
            Sin tarifas. Crea una para fijar precios por contexto.
          </li>
        </ul>
      </aside>

      <!-- detail: the selected tariff's header + price matrix -->
      <div class="detail">
        <template v-if="vm.selected.value">
          <div class="detail-head">
            <div class="fields">
              <div class="field">
                <label for="t-name">Nombre</label>
                <input
                  id="t-name"
                  class="input"
                  :value="vm.selected.value.name"
                  @change="vm.updateSelected({ name: ($event.target as HTMLInputElement).value })"
                />
              </div>
              <div class="field grow">
                <label for="t-note">Nota</label>
                <input
                  id="t-note"
                  class="input"
                  placeholder="Contexto de la tarifa (opcional)"
                  :value="vm.selected.value.note ?? ''"
                  @change="vm.updateSelected({ note: ($event.target as HTMLInputElement).value || null })"
                />
              </div>
            </div>
            <button class="btn btn-danger sm" @click="vm.removeSelected()">
              Eliminar
            </button>
          </div>

          <div class="matrix-toolbar">
            <input
              class="input search"
              type="search"
              placeholder="Buscar producto…"
              :value="vm.query.value"
              @input="vm.query.value = ($event.target as HTMLInputElement).value"
            />
            <div class="seg filter-seg">
              <button
                v-for="f in FILTERS"
                :key="f.key"
                :aria-pressed="vm.filter.value === f.key"
                @click="vm.filter.value = f.key"
              >
                {{ f.label }}
              </button>
            </div>
          </div>

          <!-- bulk bar: appears when at least one product is ticked -->
          <div v-if="vm.checkedCount.value" class="bulkbar">
            <span class="bulk-count">{{ vm.checkedCount.value }} seleccionado{{ vm.checkedCount.value === 1 ? "" : "s" }}</span>
            <button class="btn btn-primary sm" @click="openCalc">Aplicar cálculo…</button>
            <button class="btn btn-ghost sm" @click="vm.resetCheckedToBase()">Restablecer a base</button>
            <button class="btn btn-ghost sm" @click="vm.clearChecked()">Quitar selección</button>
          </div>
          <p v-else class="hint matrix-hint">
            Marca productos para aplicarles un cálculo de precio, o edita el precio
            directamente. Vacío (o igual al base) = usa el PVP del producto.
          </p>

          <table class="matrix">
            <thead>
              <tr>
                <th class="check">
                  <input
                    type="checkbox"
                    aria-label="Seleccionar todos"
                    :checked="vm.allVisibleChecked.value"
                    @change="vm.toggleAllVisible()"
                  />
                </th>
                <th>Producto</th>
                <th class="right">PVP base</th>
                <th class="right">Precio en esta tarifa</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="row in vm.rows.value"
                :key="row.product.id"
                :class="{ overridden: row.overrideCents !== null, checked: vm.isChecked(row.product.id) }"
              >
                <td class="check">
                  <input
                    type="checkbox"
                    :aria-label="`Seleccionar ${row.product.name}`"
                    :checked="vm.isChecked(row.product.id)"
                    @change="vm.toggleChecked(row.product.id)"
                  />
                </td>
                <td class="name">{{ row.product.name }}</td>
                <td class="right base">{{ centsToEuros(row.baseCents) }} €</td>
                <td class="right">
                  <div class="price-cell">
                    <input
                      class="input price"
                      inputmode="decimal"
                      :placeholder="centsToEuros(row.baseCents)"
                      :value="row.overrideCents !== null ? centsToEuros(row.overrideCents) : ''"
                      @change="commitOverride(row.product.id, ($event.target as HTMLInputElement).value)"
                    />
                    <span class="euro">€</span>
                  </div>
                </td>
              </tr>
              <tr v-if="vm.rows.value.length === 0">
                <td colspan="4" class="empty">Ningún producto coincide.</td>
              </tr>
            </tbody>
          </table>
        </template>

        <div v-else class="detail-empty">
          <p>
            <b>Ninguna tarifa seleccionada.</b><br />
            Elige una tarifa a la izquierda o crea una nueva.
          </p>
        </div>
      </div>
    </div>

    <!-- build-your-own price-change modal -->
    <div v-if="showCalc" class="modal-backdrop" @click.self="closeCalc">
      <div class="modal" role="dialog" aria-modal="true" aria-labelledby="calc-title">
        <h2 id="calc-title">
          Cambiar precios
          <span class="muted">· {{ vm.checkedCount.value }} producto{{ vm.checkedCount.value === 1 ? "" : "s" }}</span>
        </h2>

        <div class="calc-form">
          <div class="field">
            <label for="c-op">Operación</label>
            <select id="c-op" v-model="form.op" class="input">
              <option v-for="o in OPS" :key="o.key" :value="o.key">{{ o.label }}</option>
            </select>
          </div>
          <div class="field">
            <label for="c-amount">{{ currentUnit === "%" ? "Porcentaje" : "Importe" }}</label>
            <div class="amount">
              <input
                id="c-amount"
                v-model="form.amount"
                class="input"
                inputmode="decimal"
                :placeholder="currentUnit === '%' ? '10' : '0,50'"
              />
              <span class="unit">{{ currentUnit }}</span>
            </div>
          </div>
          <div class="field">
            <label>Calcular sobre</label>
            <div class="seg">
              <button :aria-pressed="form.basis === 'base'" @click="form.basis = 'base'">PVP base</button>
              <button :aria-pressed="form.basis === 'current'" @click="form.basis = 'current'">Precio actual</button>
            </div>
          </div>
          <div class="field">
            <label for="c-round">Redondeo</label>
            <select id="c-round" v-model="form.round" class="input">
              <option v-for="r in ROUNDS" :key="r.key" :value="r.key">{{ r.label }}</option>
            </select>
          </div>
        </div>

        <div class="preview">
          <div class="preview-head">Vista previa</div>
          <ul>
            <li v-for="row in vm.checkedRows.value" :key="row.product.id">
              <span class="pv-name">{{ row.product.name }}</span>
              <span class="pv-from">{{ centsToEuros(startFor(row)) }} €</span>
              <span class="pv-arrow">→</span>
              <span class="pv-to">{{ centsToEuros(vm.preview(row, spec)) }} €</span>
            </li>
          </ul>
        </div>

        <div class="modal-foot">
          <button class="btn btn-ghost" @click="closeCalc">Cancelar</button>
          <button class="btn btn-primary" @click="applyCalc">
            Aplicar a {{ vm.checkedCount.value }}
          </button>
        </div>
      </div>
    </div>
    </section>
  </ScreenPanel>
</template>

<style scoped>
/* Tokens come from @repo/ui. The screen title now lives in the ScreenPanel
   navbar (#5/#8); the panel body slot is flush, so this screen owns its padding
   — matching the Productos list wrap (#10). */
.tarifas {
  padding: 20px 24px 28px;
}
.page-sub {
  font-size: 13px;
  color: var(--muted);
  margin: 0 0 18px;
  max-width: 62ch;
}
.banner {
  margin: 0 0 14px;
  padding: 9px 12px;
  border-radius: 9px;
  font-size: 13px;
}
.banner.err {
  background: color-mix(in srgb, #b23a2e 12%, var(--panel));
  color: #b23a2e;
  border: 1px solid color-mix(in srgb, #b23a2e 30%, var(--line));
}

.split {
  display: grid;
  grid-template-columns: 240px 1fr;
  gap: 18px;
  align-items: start;
}

/* master */
.master {
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: 12px;
  overflow: hidden;
}
.master-head {
  padding: 12px;
  border-bottom: 1px solid var(--line);
}
.tlist {
  list-style: none;
  margin: 0;
  padding: 6px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.trow {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 8px;
  border: none;
  background: transparent;
  border-radius: 8px;
  padding: 9px 10px;
  cursor: pointer;
  font: inherit;
  color: inherit;
  text-align: left;
}
.trow:hover {
  background: var(--panel-2);
}
.trow[aria-current="true"] {
  background: var(--accent-soft);
  color: var(--accent);
}
.t-name {
  flex: 1;
  font-weight: 700;
  font-size: 14px;
}
.t-count {
  font-size: 12px;
  font-weight: 700;
  color: var(--muted);
  background: var(--panel-2);
  border-radius: 999px;
  min-width: 22px;
  text-align: center;
  padding: 1px 6px;
}
.trow[aria-current="true"] .t-count {
  background: color-mix(in srgb, var(--accent) 20%, var(--panel));
  color: var(--accent);
}
.empty {
  padding: 14px 10px;
  color: var(--muted);
  font-size: 13px;
}

/* detail */
.detail {
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: 12px;
  padding: 16px;
  min-height: 320px;
}
.detail-head {
  display: flex;
  align-items: flex-end;
  gap: 14px;
  margin-bottom: 14px;
}
.fields {
  display: flex;
  gap: 12px;
  flex: 1;
  min-width: 0;
}
.field {
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.field.grow {
  flex: 1;
  min-width: 0;
}
.field label {
  font-size: 12px;
  font-weight: 700;
  color: var(--muted);
}
.input {
  border: 1px solid var(--line);
  background: var(--panel-2);
  border-radius: 8px;
  padding: 8px 11px;
  font: inherit;
  font-size: 14px;
  color: inherit;
  width: 100%;
}
.input:focus {
  outline: 2px solid var(--accent);
  outline-offset: -1px;
}

.matrix-toolbar {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 10px;
}
.input.search {
  max-width: 260px;
}
.hint {
  font-size: 12px;
  color: var(--muted);
}

.matrix {
  width: 100%;
  border-collapse: collapse;
  font-size: 14px;
}
.matrix th {
  text-align: left;
  font-size: 12px;
  font-weight: 700;
  color: var(--muted);
  padding: 8px 10px;
  border-bottom: 1px solid var(--line);
}
.matrix td {
  padding: 7px 10px;
  border-bottom: 1px solid color-mix(in srgb, var(--line) 60%, transparent);
}
.matrix .right {
  text-align: right;
}
.matrix .name {
  font-weight: 600;
}
.matrix .base {
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}
.matrix tr.overridden .name::after {
  content: "tarifa";
  margin-left: 8px;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--accent);
  background: var(--accent-soft);
  border-radius: 999px;
  padding: 1px 6px;
  vertical-align: middle;
}
.price-cell {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  justify-content: flex-end;
}
.input.price {
  width: 92px;
  text-align: right;
  font-variant-numeric: tabular-nums;
}
tr.overridden .input.price {
  border-color: color-mix(in srgb, var(--accent) 45%, var(--line));
  background: color-mix(in srgb, var(--accent-soft) 45%, var(--panel));
}
.euro {
  color: var(--muted);
  font-size: 13px;
}

.detail-empty {
  display: grid;
  place-items: center;
  min-height: 260px;
  color: var(--muted);
  font-size: 14px;
  text-align: center;
}

/* buttons (match products list) */
.btn {
  border: none;
  cursor: pointer;
  border-radius: 9px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 10px 15px;
  font-size: 14px;
  font-family: inherit;
  color: inherit;
}
.btn.sm {
  padding: 8px 12px;
  font-size: 13px;
}
.btn-primary {
  background: var(--accent);
  color: var(--accent-ink);
  box-shadow: 0 8px 18px -12px color-mix(in srgb, var(--accent) 80%, transparent);
}
.btn-primary:hover {
  filter: brightness(1.04);
}
/* the "+ Nueva tarifa" button fills the master column head */
.master-head .btn {
  width: 100%;
}
.btn-danger {
  background: transparent;
  color: #b23a2e;
  border: 1px solid color-mix(in srgb, #b23a2e 35%, var(--line));
}
.btn-danger:hover {
  background: color-mix(in srgb, #b23a2e 10%, var(--panel));
}
.btn-ghost {
  background: var(--panel-2);
  border: 1px solid var(--line);
}
.btn-ghost:hover {
  background: color-mix(in srgb, var(--accent-soft) 40%, var(--panel-2));
}

/* segmented control (filter + basis toggle) */
.seg {
  display: inline-flex;
  border: 1px solid var(--line);
  border-radius: 9px;
  overflow: hidden;
  background: var(--panel-2);
}
.seg button {
  border: none;
  background: transparent;
  padding: 7px 12px;
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  color: var(--muted);
  cursor: pointer;
}
.seg button + button {
  border-left: 1px solid var(--line);
}
.seg button[aria-pressed="true"] {
  background: var(--accent);
  color: var(--accent-ink);
}
.filter-seg {
  margin-left: auto;
}

/* bulk-action bar */
.bulkbar {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
  padding: 8px 10px;
  border: 1px solid color-mix(in srgb, var(--accent) 30%, var(--line));
  background: color-mix(in srgb, var(--accent-soft) 40%, var(--panel));
  border-radius: 10px;
}
.bulk-count {
  font-size: 13px;
  font-weight: 700;
  color: var(--accent);
  margin-right: auto;
}
.matrix-hint {
  font-size: 12px;
  color: var(--muted);
  margin: 0 0 10px;
}

/* checkbox column */
.matrix th.check,
.matrix td.check {
  width: 34px;
  text-align: center;
  padding-right: 0;
}
.matrix input[type="checkbox"] {
  accent-color: var(--accent);
  cursor: pointer;
}
.matrix tr.checked td {
  background: color-mix(in srgb, var(--accent-soft) 30%, transparent);
}

/* modal */
.modal-backdrop {
  position: fixed;
  inset: 0;
  background: color-mix(in srgb, #211e19 45%, transparent);
  display: grid;
  place-items: center;
  z-index: 50;
  padding: 20px;
}
.modal {
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: 14px;
  padding: 20px;
  width: min(520px, 100%);
  max-height: 88vh;
  overflow: auto;
  box-shadow: 0 24px 60px -20px color-mix(in srgb, #211e19 60%, transparent);
}
.modal h2 {
  margin: 0 0 16px;
  font-size: 18px;
  font-weight: 800;
}
.modal h2 .muted {
  color: var(--muted);
  font-weight: 600;
}
.calc-form {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}
.calc-form .field {
  min-width: 0;
}
.amount {
  display: flex;
  align-items: center;
  gap: 6px;
}
.amount .unit {
  font-weight: 700;
  color: var(--muted);
}
.preview {
  margin-top: 16px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--panel-2);
  overflow: hidden;
}
.preview-head {
  font-size: 12px;
  font-weight: 700;
  color: var(--muted);
  padding: 8px 12px;
  border-bottom: 1px solid var(--line);
}
.preview ul {
  list-style: none;
  margin: 0;
  padding: 6px;
  max-height: 220px;
  overflow: auto;
}
.preview li {
  display: grid;
  grid-template-columns: 1fr auto auto auto;
  align-items: center;
  gap: 8px;
  padding: 5px 8px;
  font-size: 13px;
}
.pv-name {
  font-weight: 600;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.pv-from {
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}
.pv-arrow {
  color: var(--muted);
}
.pv-to {
  font-weight: 800;
  color: var(--accent);
  font-variant-numeric: tabular-nums;
}
.modal-foot {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 18px;
}
.modal-foot .btn-primary {
  width: auto;
}

@media (max-width: 720px) {
  .split {
    grid-template-columns: 1fr;
  }
}
</style>
