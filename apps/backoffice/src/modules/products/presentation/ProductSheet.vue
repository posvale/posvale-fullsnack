<script setup lang="ts">
// The product sheet — the canonical restaurant product editor, and the design
// system's REFERENCE MIGRATION (design-system ticket 06): the first screen
// rebuilt end-to-end on Nuxt UI v4. It proves the pattern every later screen
// follows and is the source material for the component-mapping playbook (07).
//
// Presentation-only re-platform: the view-model (useProductSheet) and the whole
// domain/use-case layer are UNTOUCHED — this component still just binds the VM's
// state and forwards events. What changed is the markup: hand-rolled inputs /
// selects / switches / buttons / toast are now U* components, forms sit on
// UForm + UFormField, save feedback is useToast. Bespoke bits with no U*
// equivalent — the live TPV tile preview and the modifier-group builder shell —
// stay bespoke composites, re-skinned on the shared tokens (map keep-list).
import { computed, onMounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useProductSheet } from "./view-models/useProductSheet";
import { COURSE_OPTIONS, euros } from "./labels";
import { TAX_RATES } from "../domain/model/product";
import type { Modifier } from "../../../generated/modifiers/types";

const route = useRoute();
const router = useRouter();
const id = (route.params.id as string | undefined) ?? null;

const {
  isNew,
  title,
  notFound,
  saving,
  error,
  draft,
  priceText,
  commitPrice,
  categoryOptions,
  stationOptions,
  attachedGroups,
  availableGroups,
  canAttach,
  attachGroup,
  detachGroup,
  moveGroup,
  allergens,
  isAllergen,
  toggleAllergen,
  colors,
  setColor,
  halfEnabled,
  halfHint,
  toggleHalf,
  isSixed,
  toggle86,
  preview,
  status,
  load,
  save,
} = useProductSheet(id);

onMounted(load);

// ----- USelect item lists ({ label, value }) derived from the VM's options -----
// value widened to the domain field's `number` (TAX_RATES is `as const`, which
// would otherwise narrow USelect's model below draft.tax_rate: number).
const taxItems: { label: string; value: number }[] = TAX_RATES.map((t) => ({
  label: String(t),
  value: t,
}));
const courseItems = COURSE_OPTIONS.map((o) => ({ label: o.label, value: o.value }));
const categoryItems = computed(() =>
  categoryOptions.value.map((c) => ({ label: c.name, value: c.id })),
);
// value typed `string | null` to match the nullable draft.station_id (as with
// course's nullable option) — USelect's model must admit the unset null state.
const stationItems = computed<{ label: string; value: string | null }[]>(() =>
  stationOptions.value.map((s) => ({ label: s.name, value: s.id })),
);
const availableGroupItems = computed(() =>
  availableGroups.value.map((g) => ({ label: g.name, value: g.id })),
);

// ----- toast (Nuxt UI, replaces the hand-rolled proto toast) -----
const toast = useToast();

function goBack(): void {
  void router.push("/productos");
}

async function onSave(): Promise<void> {
  const result = await save();
  result.match(
    () => {
      toast.add({
        title: "Producto guardado",
        description: "Nada que sincronizar",
        icon: "i-lucide-check",
        color: "success",
      });
      window.setTimeout(goBack, 700);
    },
    () => {
      // The VM already surfaced the message into `error`; keep the sheet open
      // and echo it as an error toast.
      toast.add({
        title: "No se pudo guardar",
        description: error.value ?? undefined,
        icon: "i-lucide-triangle-alert",
        color: "error",
      });
    },
  );
}

// The "+ Añadir" picker's selected group id; attaching clears it back to "".
const pickGroupId = ref("");
async function onAttach(): Promise<void> {
  const gid = pickGroupId.value;
  if (!gid) return;
  pickGroupId.value = "";
  await attachGroup(gid);
}

// Read-only option label: "Extra jamón +2,00 €" / "Media ración −40%".
function optLabel(o: Modifier): string {
  if (o.price_delta_pct != null && o.price_delta_pct !== 0) {
    const sign = o.price_delta_pct > 0 ? "+" : "−";
    return `${o.name} ${sign}${Math.abs(o.price_delta_pct)}%`;
  }
  if (o.price_delta_cents !== 0) {
    const sign = o.price_delta_cents > 0 ? "+" : "−";
    return `${o.name} ${sign}${euros(Math.abs(o.price_delta_cents))} €`;
  }
  return o.name;
}

function groupRule(required: boolean, min: number, max: number): string {
  if (required) return `obligatorio · elige ${min === max ? min : `${min}–${max}`}`;
  return max <= 1 ? "opcional · elige 1" : `opcional · hasta ${max}`;
}
</script>

<template>
  <section class="sheet-view">
    <div class="sheet-head">
      <UButton
        variant="ghost"
        color="neutral"
        icon="i-lucide-chevron-left"
        @click="goBack"
      >
        Productos
      </UButton>
      <div>
        <h1>{{ title }}</h1>
        <div class="sub">
          Registro canónico de Posvale · se edita aquí, sin sincronización externa
        </div>
      </div>
    </div>

    <UAlert
      v-if="notFound"
      color="error"
      variant="subtle"
      icon="i-lucide-triangle-alert"
      title="Producto no encontrado"
      description="Puede que se haya eliminado."
    />

    <UForm v-else :state="draft" @submit="onSave">
      <div class="sheet-grid">
        <!-- left: the form -->
        <div class="col">
          <!-- básicos -->
          <UCard>
            <template #header><span class="card-title">Datos básicos</span></template>
            <div class="grid2">
              <UFormField label="Nombre" class="span">
                <UInput v-model="draft.name" class="w-full" />
              </UFormField>

              <UFormField label="Precio (PVP)">
                <UInput
                  v-model="priceText"
                  inputmode="decimal"
                  class="w-full tabular"
                  @update:model-value="commitPrice"
                >
                  <template #leading><span class="lead-sym">€</span></template>
                </UInput>
              </UFormField>

              <UFormField label="IVA">
                <USelect v-model="draft.tax_rate" :items="taxItems" class="w-full" />
              </UFormField>

              <UFormField label="Categoría TPV">
                <USelect
                  v-model="draft.category_id"
                  :items="categoryItems"
                  class="w-full"
                />
              </UFormField>

              <UFormField label="Color de botón">
                <!-- Bespoke swatch picker: a FIXED brand palette + "sin color".
                     UColorPicker offers free-form color (behavior change), so the
                     palette control stays bespoke, re-skinned on tokens. -->
                <div class="swatches">
                  <button
                    v-for="c in colors"
                    :key="c"
                    type="button"
                    class="swatch"
                    :style="{ background: c }"
                    :aria-pressed="draft.button_color === c"
                    :title="c"
                    @click="setColor(c)"
                  />
                  <button
                    type="button"
                    class="swatch none"
                    :aria-pressed="!draft.button_color"
                    title="Sin color"
                    @click="setColor(null)"
                  >
                    ∅
                  </button>
                </div>
              </UFormField>

              <USwitch
                v-model="draft.visible_in_pos"
                class="span"
                label="Visible en el TPV"
                description="Aparece en la cuadrícula del terminal"
              />
            </div>
          </UCard>

          <!-- cocina -->
          <UCard>
            <template #header><span class="card-title">Cocina y servicio</span></template>
            <div class="grid2">
              <UFormField label="Pase">
                <USelect v-model="draft.course" :items="courseItems" class="w-full" />
              </UFormField>

              <UFormField label="Estación de preparación">
                <USelect
                  v-model="draft.station_id"
                  :items="stationItems"
                  class="w-full"
                />
              </UFormField>

              <UFormField label="Tiempo de preparación" help="minutos · secuenciación de cocina">
                <UInputNumber
                  v-model="draft.prep_minutes"
                  :min="0"
                  class="w-full"
                />
              </UFormField>

              <UFormField label="Media ración">
                <USwitch
                  :model-value="halfEnabled"
                  :label="halfHint"
                  @update:model-value="toggleHalf"
                />
              </UFormField>

              <UFormField class="span" label="Alérgenos" help="obligatorio visibles en la comanda">
                <div class="chips">
                  <UButton
                    v-for="a in allergens"
                    :key="a"
                    size="sm"
                    :color="isAllergen(a) ? 'error' : 'neutral'"
                    :variant="isAllergen(a) ? 'soft' : 'outline'"
                    @click="toggleAllergen(a)"
                  >
                    {{ a }}
                  </UButton>
                </div>
              </UFormField>
            </div>
          </UCard>

          <!-- modificadores — attach/detach/reorder existing groups; options are
               edited on the Modificadores screen, read-only here. Bespoke builder
               shell (map keep-list), controls re-skinned on U*. -->
          <UCard>
            <template #header>
              <div class="card-title with-count">
                Modificadores
                <UBadge color="neutral" variant="subtle" size="sm">
                  {{ attachedGroups.length }}
                  {{ attachedGroups.length === 1 ? "grupo" : "grupos" }}
                </UBadge>
              </div>
            </template>

            <p v-if="attachedGroups.length === 0" class="empty">
              Sin modificadores. Los productos con opciones abren una hoja al
              tocarlos en el TPV.
            </p>

            <div
              v-for="(g, i) in attachedGroups"
              :key="g.join.id"
              class="modgroup"
            >
              <div class="mg-top">
                <span class="mg-name">{{ g.group.name }}</span>
                <span class="mg-rule">
                  {{ groupRule(g.group.required, g.group.min_select, g.group.max_select) }}
                </span>
                <span class="mg-actions">
                  <UButton
                    size="xs"
                    square
                    variant="ghost"
                    color="neutral"
                    icon="i-lucide-arrow-up"
                    title="Subir"
                    :disabled="i === 0"
                    @click="moveGroup(g.join.id, -1)"
                  />
                  <UButton
                    size="xs"
                    square
                    variant="ghost"
                    color="neutral"
                    icon="i-lucide-arrow-down"
                    title="Bajar"
                    :disabled="i === attachedGroups.length - 1"
                    @click="moveGroup(g.join.id, 1)"
                  />
                  <UButton
                    size="xs"
                    square
                    variant="ghost"
                    color="error"
                    icon="i-lucide-x"
                    title="Quitar"
                    @click="detachGroup(g.join.id)"
                  />
                </span>
              </div>
              <div class="mg-opts">
                <UBadge
                  v-for="o in g.options"
                  :key="o.id"
                  color="neutral"
                  variant="subtle"
                >
                  {{ optLabel(o) }}
                </UBadge>
              </div>
            </div>

            <div v-if="canAttach" class="mg-add">
              <USelect
                v-model="pickGroupId"
                :items="availableGroupItems"
                :disabled="availableGroups.length === 0"
                :placeholder="availableGroups.length ? 'Añadir grupo…' : 'Todos los grupos ya están añadidos'"
                class="flex-1"
              />
              <UButton
                variant="soft"
                icon="i-lucide-plus"
                :disabled="!pickGroupId"
                @click="onAttach"
              >
                Añadir
              </UButton>
            </div>
            <p v-else class="empty">
              Guarda el producto para añadir grupos de modificadores.
            </p>
          </UCard>

          <!-- disponibilidad -->
          <UCard>
            <template #header><span class="card-title">Disponibilidad</span></template>
            <USwitch
              :model-value="isSixed"
              color="error"
              label="86 · Agotado hoy"
              description="Se agrisa al instante en todos los terminales; se restablece al cierre"
              @update:model-value="toggle86"
            />
          </UCard>
        </div>

        <!-- right: live preview -->
        <aside class="side">
          <UCard>
            <template #header><span class="pc-title">Así se ve en el TPV</span></template>
            <div class="tpv-tile" :class="{ is86: preview.is86 }">
              <span
                class="tt-accent"
                :style="{ background: preview.color ?? 'transparent' }"
              />
              <span class="tt-name">{{ preview.name }}</span>
              <div class="tt-foot">
                <span class="tt-price tabular">{{ preview.priceLabel }}</span>
                <span class="tt-tax">{{ preview.taxLabel }}</span>
              </div>
              <span v-if="preview.is86" class="tt-flag">86</span>
              <span v-else-if="preview.hidden" class="tt-hidden">Oculto</span>
            </div>
          </UCard>

          <UCard>
            <template #header><span class="pc-title">Estado</span></template>
            <div class="status-list">
              <div v-for="row in status" :key="row.label" class="sl">
                <span>{{ row.label }}</span><b>{{ row.value }}</b>
              </div>
            </div>
          </UCard>

          <UAlert
            color="primary"
            variant="subtle"
            icon="i-lucide-info"
            description="Es un registro propio de Posvale. Al guardar no se sincroniza nada: el proveedor fiscal lo verá con el precio nuevo en el próximo ticket que lo incluya."
          />
        </aside>
      </div>

      <div class="sheet-actions">
        <span v-if="error" class="save-error">{{ error }}</span>
        <UButton type="button" variant="ghost" color="neutral" @click="goBack">
          Cancelar
        </UButton>
        <UButton type="submit" :loading="saving">
          {{ isNew ? "Crear producto" : "Guardar producto" }}
        </UButton>
      </div>
    </UForm>
  </section>
</template>

<style scoped>
/* Layout + the bespoke composites that have no U* equivalent (swatch palette,
   modifier-group builder shell, TPV tile). Standard controls now come from U*. */
.sheet-head {
  display: flex;
  align-items: center;
  gap: 14px;
  margin-bottom: 18px;
}
.sheet-head h1 {
  margin: 0;
  font-size: 20px;
  font-weight: 800;
  letter-spacing: -0.02em;
}
.sheet-head .sub {
  font-size: 12.5px;
  color: var(--muted);
  margin-top: 2px;
}

.sheet-grid {
  display: grid;
  grid-template-columns: 1fr 320px;
  gap: 18px;
  align-items: start;
}
.col {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.card-title {
  font-weight: 750;
  font-size: 14px;
}
.card-title.with-count {
  display: flex;
  align-items: center;
  gap: 8px;
}
.grid2 {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px;
}
.span {
  grid-column: 1 / -1;
}
.tabular {
  font-variant-numeric: tabular-nums;
}
.lead-sym {
  color: var(--faint);
}
.empty {
  font-size: 11.5px;
  color: var(--faint);
}

/* Toggle-chip allergen row + swatch palette. */
.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
}
.swatches {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
.swatch {
  width: 30px;
  height: 30px;
  border-radius: 8px;
  cursor: pointer;
  border: 2px solid transparent;
  box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.12);
  padding: 0;
}
.swatch[aria-pressed="true"] {
  border-color: var(--ink);
}
.swatch.none {
  background: var(--panel-2);
  display: grid;
  place-items: center;
  color: var(--faint);
  box-shadow: inset 0 0 0 1px var(--line-strong);
  font-size: 15px;
}

/* Bespoke modifier-group builder shell (controls inside are U*). */
.modgroup {
  border: 1px solid var(--line);
  border-radius: 9px;
  padding: 12px 14px;
}
.modgroup + .modgroup {
  margin-top: 10px;
}
.modgroup .mg-top {
  display: flex;
  align-items: center;
  gap: 8px;
}
.modgroup .mg-name {
  font-weight: 700;
  font-size: 14px;
  flex: 1;
}
.modgroup .mg-rule {
  font-size: 11.5px;
  color: var(--faint);
}
.modgroup .mg-actions {
  display: inline-flex;
  gap: 3px;
}
.modgroup .mg-opts {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 9px;
}
.mg-add {
  display: flex;
  gap: 8px;
  margin-top: 12px;
}

/* right column preview */
.side {
  position: sticky;
  top: 0;
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.pc-title {
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.07em;
  color: var(--faint);
}
.tpv-tile {
  position: relative;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  padding: 14px;
  min-height: 100px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 10px;
  background: var(--panel-2);
}
.tpv-tile .tt-accent {
  position: absolute;
  left: 0;
  top: 12px;
  bottom: 12px;
  width: 4px;
  border-radius: 3px;
}
.tpv-tile .tt-name {
  font-size: 15px;
  font-weight: 650;
  padding-left: 8px;
}
.tpv-tile .tt-foot {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding-left: 8px;
}
.tpv-tile .tt-price {
  font-weight: 800;
}
.tpv-tile .tt-tax {
  font-size: 11px;
  color: var(--faint);
}
.tpv-tile.is86 {
  opacity: 0.6;
  border-style: dashed;
}
.tpv-tile .tt-flag {
  position: absolute;
  top: 8px;
  right: 8px;
  font-size: 9.5px;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  padding: 2px 6px;
  border-radius: 5px;
  background: var(--danger-soft);
  color: var(--danger);
}
.tpv-tile .tt-hidden {
  position: absolute;
  top: 8px;
  right: 8px;
  font-size: 9.5px;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  padding: 2px 6px;
  border-radius: 5px;
  background: var(--panel);
  color: var(--faint);
  border: 1px solid var(--line);
}

.status-list {
  display: flex;
  flex-direction: column;
  gap: 9px;
}
.status-list .sl {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 13px;
}
.status-list .sl span:first-child {
  color: var(--muted);
}

.sheet-actions {
  position: sticky;
  bottom: 0;
  margin-top: 18px;
  padding: 14px 0 4px;
  display: flex;
  gap: 10px;
  align-items: center;
  justify-content: flex-end;
  background: linear-gradient(to top, var(--bg) 60%, transparent);
}
.save-error {
  color: var(--danger);
  font-size: 13px;
  font-weight: 600;
  margin-right: auto;
}

@media (max-width: 980px) {
  .sheet-grid {
    grid-template-columns: 1fr;
  }
  .side {
    position: static;
  }
}
</style>
