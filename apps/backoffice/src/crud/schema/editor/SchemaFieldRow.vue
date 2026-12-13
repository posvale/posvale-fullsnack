<script setup lang="ts">
// «Colecciones» editor (ticket 02) — one CUSTOM field of a collection, as a
// PocketBase-style collapsible accordion. Collapsed: type-icon chip · name input ·
// state badges · settings gear. Expanded: per-type options + footer toggles
// (Obligatorio / En la lista / En el formulario) and a ⋯ menu (Duplicar / Subir /
// Bajar / Eliminar).
//
// Controlled: every edit is routed up through `patch` — a per-field callback the
// parent binds to `SchemaRepository.updateField` (live collections) or to a local
// mutation (an uncommitted net-new draft). System fields never reach this row;
// they're configured in the "Campos" tab's configurator table.
import { ref } from "vue";
import { slugify, typeMeta, type SchemaField } from "../model";
import DefaultValueInput from "./DefaultValueInput.vue";

interface RefChoice {
  value: string;
  label: string;
}

const props = defineProps<{
  field: SchemaField;
  collections: RefChoice[];
  index: number;
  count: number;
  defaultOpen?: boolean;
  /** Apply an edit to this field (repo write, or local for a draft). */
  patch: (partial: Partial<SchemaField>) => void;
}>();
const emit = defineEmits<{
  (e: "move", dir: -1 | 1): void;
  (e: "remove"): void;
  (e: "duplicate"): void;
}>();

const open = ref(Boolean(props.defaultOpen));
const menuOpen = ref(false);

function onName(e: Event): void {
  props.patch({ key: slugify((e.target as HTMLInputElement).value) });
}
function setMultiple(multiple: boolean): void {
  const maxSelect = multiple
    ? Math.max(2, props.field.type === "select" ? props.field.options.length || 2 : 10)
    : 1;
  props.patch({ maxSelect });
}
function editOption(i: number, part: { value?: string; label?: string }): void {
  props.patch({ options: props.field.options.map((o, j) => (j === i ? { ...o, ...part } : o)) });
}
function addOption(): void {
  props.patch({ options: [...props.field.options, { value: "", label: "" }] });
}
function removeOption(i: number): void {
  props.patch({ options: props.field.options.filter((_, j) => j !== i) });
}
</script>

<template>
  <div class="fr" :class="{ open }">
    <!-- summary -->
    <div class="fr-sum" @click="open = !open">
      <span class="chip" :title="typeMeta(field.type).label"><i :class="typeMeta(field.type).ri" /></span>
      <input
        class="name"
        :value="field.key"
        placeholder="Nombre del campo*"
        spellcheck="false"
        @click.stop
        @change="onName"
      />
      <div class="badges">
        <span v-if="field.required" class="badge ok">Obligatorio</span>
        <span v-if="!field.inList && !field.inForm" class="badge no">Oculto</span>
      </div>
      <button class="gear" :class="{ on: open }" title="Opciones" @click.stop="open = !open">
        <i class="ri-settings-3-line" />
      </button>
    </div>

    <!-- expanded body -->
    <div v-if="open" class="fr-body">
      <div class="grid">
        <!-- the visible label CrudScreen renders -->
        <label class="fld">
          <span class="l">Etiqueta visible</span>
          <input
            :value="field.label"
            placeholder="Cómo se muestra en la lista y el formulario"
            @change="patch({ label: ($event.target as HTMLInputElement).value })"
          />
        </label>

        <!-- number / money -->
        <template v-if="field.type === 'number' || field.type === 'money'">
          <label class="fld sm"><span class="l">Mínimo</span>
            <input
              type="number"
              :value="field.min ?? ''"
              placeholder="—"
              @change="patch({ min: ($event.target as HTMLInputElement).value === '' ? null : Number(($event.target as HTMLInputElement).value) })"
            /></label>
        </template>

        <!-- select -->
        <template v-else-if="field.type === 'select'">
          <div class="fld full">
            <span class="l">Opciones</span>
            <div class="opts">
              <div v-for="(o, oi) in field.options" :key="oi" class="opt">
                <input
                  class="mono"
                  :value="o.value"
                  placeholder="valor"
                  spellcheck="false"
                  @change="editOption(oi, { value: ($event.target as HTMLInputElement).value })"
                />
                <input
                  :value="o.label"
                  placeholder="etiqueta"
                  @change="editOption(oi, { label: ($event.target as HTMLInputElement).value })"
                />
                <button class="x" title="Quitar" @click="removeOption(oi)"><i class="ri-close-line" /></button>
              </div>
              <button class="mini" @click="addOption"><i class="ri-add-line" /> Añadir opción</button>
            </div>
          </div>
          <label class="fld sm"><span class="l">Selección</span>
            <select
              :value="String(field.maxSelect > 1)"
              @change="setMultiple(($event.target as HTMLSelectElement).value === 'true')"
            >
              <option value="false">Única</option>
              <option value="true">Múltiple</option>
            </select>
          </label>
          <label v-if="field.maxSelect > 1" class="fld sm"><span class="l">Máx. a elegir</span>
            <input
              type="number"
              min="2"
              :value="field.maxSelect"
              @change="patch({ maxSelect: Math.max(2, Number(($event.target as HTMLInputElement).value) || 2) })"
            /></label>
        </template>

        <!-- ref / relation -->
        <template v-else-if="field.type === 'ref'">
          <label class="fld"><span class="l">Colección relacionada</span>
            <select
              :value="field.ref ?? ''"
              @change="patch({ ref: ($event.target as HTMLSelectElement).value || null })"
            >
              <option value="" disabled>Selecciona…</option>
              <option v-for="c in collections" :key="c.value" :value="c.value">{{ c.label }}</option>
            </select>
          </label>
          <label class="fld sm"><span class="l">Selección</span>
            <select
              :value="String(field.maxSelect > 1)"
              @change="setMultiple(($event.target as HTMLSelectElement).value === 'true')"
            >
              <option value="false">Única</option>
              <option value="true">Múltiple</option>
            </select>
          </label>
          <label v-if="field.maxSelect > 1" class="fld sm"><span class="l">Máx. a elegir</span>
            <input
              type="number"
              min="2"
              :value="field.maxSelect"
              @change="patch({ maxSelect: Math.max(2, Number(($event.target as HTMLInputElement).value) || 2) })"
            /></label>
        </template>

        <label class="fld"><span class="l">Valor por defecto</span>
          <DefaultValueInput :field="field" @update="patch({ defaultValue: $event })" /></label>

        <label class="fld full"><span class="l">Texto de ayuda</span>
          <input
            :value="field.hint ?? ''"
            placeholder="Se muestra bajo el campo (opcional)"
            @change="patch({ hint: ($event.target as HTMLInputElement).value })"
          /></label>
      </div>

      <!-- footer toggles -->
      <div class="fr-foot">
        <label class="chk">
          <input
            type="checkbox"
            :checked="field.required"
            @change="patch({ required: ($event.target as HTMLInputElement).checked })"
          /> Obligatorio
        </label>
        <label class="chk">
          <input
            type="checkbox"
            :checked="field.inList"
            @change="patch({ inList: ($event.target as HTMLInputElement).checked })"
          /> En la lista
        </label>
        <label class="chk">
          <input
            type="checkbox"
            :checked="field.inForm"
            @change="patch({ inForm: ($event.target as HTMLInputElement).checked })"
          /> En el formulario
        </label>
        <div class="sp" />
        <div class="more">
          <button class="gear" title="Más" @click.stop="menuOpen = !menuOpen"><i class="ri-more-line" /></button>
          <div v-if="menuOpen" class="menu" @click="menuOpen = false">
            <button @click="emit('duplicate')"><i class="ri-file-copy-line" /> Duplicar</button>
            <button :disabled="index === 0" @click="emit('move', -1)"><i class="ri-arrow-up-line" /> Subir</button>
            <button :disabled="index === count - 1" @click="emit('move', 1)"><i class="ri-arrow-down-line" /> Bajar</button>
            <hr />
            <button class="danger" @click="emit('remove')"><i class="ri-delete-bin-line" /> Eliminar</button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.fr { background: var(--panel); border: 1px solid var(--line); border-radius: 8px; margin-bottom: 6px; }
.fr.open { border-color: color-mix(in srgb, var(--accent) 45%, var(--line)); box-shadow: 0 6px 20px -16px color-mix(in srgb, var(--ink) 70%, transparent); }

.fr-sum { display: flex; align-items: center; gap: 10px; padding: 8px 10px; cursor: pointer; }
.chip {
  width: 30px; height: 30px; border-radius: 7px; display: grid; place-items: center; flex: none;
  background: var(--panel-2); color: var(--muted); font-size: 16px; border: 1px solid var(--line);
}
.name {
  flex: 1; min-width: 0; font: inherit; font-size: 14px; font-weight: 600; font-family: ui-monospace, monospace;
  padding: 7px 9px; border: 1px solid transparent; border-radius: 7px; background: transparent; color: inherit;
}
.name:hover { border-color: var(--line); }
.name:focus { outline: none; border-color: var(--accent); background: var(--bg); }
.badges { display: flex; gap: 5px; }
.badge { font-size: 10px; font-weight: 700; letter-spacing: 0.02em; padding: 2px 7px; border-radius: 999px; white-space: nowrap; }
.badge.ok { color: var(--success, #3f7d4e); background: color-mix(in srgb, var(--success, #3f7d4e) 15%, transparent); }
.badge.no { color: var(--danger); background: var(--danger-soft); }
.gear {
  width: 30px; height: 30px; border-radius: 7px; border: 1px solid transparent; background: transparent;
  color: var(--muted); cursor: pointer; font-size: 16px; display: grid; place-items: center; flex: none;
}
.gear:hover { border-color: var(--line); background: var(--panel-2); }
.gear.on { color: var(--accent); }

.fr-body { border-top: 1px solid var(--line); padding: 14px 12px 10px; }
.grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 12px 14px; }
.fld { display: flex; flex-direction: column; gap: 5px; }
.fld.full { grid-column: 1 / -1; }
.fld.sm { max-width: 220px; }
.fld .l { font-size: 11px; font-weight: 700; letter-spacing: 0.03em; text-transform: uppercase; color: var(--faint); }
.fld input, .fld select {
  font: inherit; font-size: 13px; padding: 8px 10px; border: 1px solid var(--line); border-radius: 7px;
  background: var(--bg); color: inherit; width: 100%;
}
.fld input:focus, .fld select:focus { outline: none; border-color: var(--accent); }
.fld .mono { font-family: ui-monospace, monospace; }

.opts { display: flex; flex-direction: column; gap: 6px; }
.opt { display: grid; grid-template-columns: 1fr 1fr auto; gap: 6px; align-items: center; }
.opt input { font: inherit; font-size: 13px; padding: 7px 9px; border: 1px solid var(--line); border-radius: 7px; background: var(--bg); color: inherit; }
.opt .mono { font-family: ui-monospace, monospace; }
.x { border: none; background: transparent; color: var(--faint); cursor: pointer; font-size: 15px; }
.x:hover { color: var(--danger); }
.mini {
  align-self: start; display: inline-flex; align-items: center; gap: 5px; font: inherit; font-size: 12px;
  font-weight: 650; color: var(--accent); background: var(--accent-soft); border: none; border-radius: 7px;
  padding: 6px 10px; cursor: pointer;
}

.fr-foot { display: flex; align-items: center; gap: 16px; margin-top: 14px; padding-top: 12px; border-top: 1px solid var(--line); }
.chk { display: inline-flex; align-items: center; gap: 7px; font-size: 13px; color: var(--muted); cursor: pointer; }
.chk input { width: 15px; height: 15px; }
.sp { flex: 1; }
.more { position: relative; }
.menu {
  position: absolute; right: 0; bottom: calc(100% + 6px); z-index: 20; min-width: 170px;
  background: var(--panel); border: 1px solid var(--line); border-radius: 10px; padding: 5px;
  box-shadow: 0 16px 40px -12px color-mix(in srgb, var(--ink) 55%, transparent);
}
.menu button {
  width: 100%; display: flex; align-items: center; gap: 9px; font: inherit; font-size: 13px; text-align: left;
  padding: 8px 10px; border: none; border-radius: 7px; background: transparent; color: inherit; cursor: pointer;
}
.menu button:hover:not(:disabled) { background: var(--panel-2); }
.menu button:disabled { opacity: 0.4; cursor: default; }
.menu button.danger { color: var(--danger); }
.menu hr { border: none; border-top: 1px solid var(--line); margin: 4px 2px; }
.menu i { font-size: 15px; }
</style>
