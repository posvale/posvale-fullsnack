<script setup lang="ts">
// «Colecciones» editor (ticket 02) — the PocketBase-style collection editor pane
// of the master/detail screen: header (name + Base/Vista type + ⋯ menu), tabs
// (Campos · Campos personalizados · Hooks) and a footer. The port of the approved
// prototype (src/prototype/schema-editor/CollectionDetail.vue) onto the REAL
// schema-as-data seam (ticket 01).
//
// The write seam — the whole point of the SchemaRepository (di/container.ts):
//  - An EXISTING collection is the live reactive `schemaState` row. Every edit is
//    routed through `schemaRepository`, which mutates that row → the collection's
//    real CrudScreen re-renders live (proven end-to-end in ticket 03). Swapping the
//    mock repo for a PocketBase one stays a one-line container change.
//  - A NET-NEW collection is an uncommitted local `draft` (props.isNew). Its edits
//    mutate the draft in place; "Crear" commits it through `createCollection` +
//    `createField`, then the host selects the persisted row.
// System collections lock identity: name fixed, not deletable, shipped fields
// configurable only for list/form/default. View collections are read-only and land
// in ticket 06 — the type selector exists here, but its SQL/derived-field editor
// is deferred.
import { ref, computed } from "vue";
import { useRouter } from "vue-router";
import { okAsync } from "neverthrow";
import { schemaRepository as repo } from "../../../di/container";
import { schemaState } from "../../../infrastructure/mock/schema-store";
import { RepoError } from "../../../shared/errors";
import {
  FIELD_TYPES,
  fieldId,
  slugify,
  typeMeta,
  type CollectionType,
  type FieldType,
  type SchemaCollection,
  type SchemaField,
} from "../model";
import { deriveViewFields, STARTER_VIEW_QUERY } from "../view";
import type { NewFieldInput } from "../schema-repository";
import SchemaFieldRow from "./SchemaFieldRow.vue";
import DefaultValueInput from "./DefaultValueInput.vue";

const props = defineProps<{ col: SchemaCollection; isNew?: boolean }>();
const emit = defineEmits<{ (e: "delete"): void; (e: "created", key: string): void }>();

const error = ref<string | null>(null);
function fail(e: RepoError): void {
  error.value = e.message;
}

const router = useRouter();
const isView = computed(() => props.col.type === "view");
// A view's fields are read-only, derived from its SQL SELECT (ticket 06). The mock
// derivation lives in ../view, isolated so a real backend can replace it.
const viewFields = computed(() => deriveViewFields(props.col.query ?? ""));

// Custom fields (the ones you add) drive the main view; shipped system fields are
// tucked into the "Campos" configurator — they're locked, so listing them inline
// gets in the way.
const customFields = computed(() => props.col.fields.filter((f) => !f.system));
const shippedSystem = computed(() => props.col.fields.filter((f) => f.system));
const activeCustomCount = computed(() => customFields.value.filter((f) => f.inList || f.inForm).length);
const activeHooksCount = computed(() => (props.col.hooks ?? []).filter((h) => h.enabled).length);

// View → land on Query; base → the system configurator if any, else custom fields.
const tab = ref<"fields" | "system" | "hooks" | "query">(
  props.col.type === "view"
    ? "query"
    : props.col.system && shippedSystem.value.length
      ? "system"
      : "fields",
);
const pickerOpen = ref(false);
const headMenu = ref(false);
const typeMenu = ref(false);
const justAdded = ref<string | null>(null);

// Ref-field targets — every other collection is fair game.
const choices = computed(() =>
  schemaState.collections.filter((c) => c.key !== props.col.key).map((c) => ({ value: c.key, label: c.title })),
);

const TYPE_META: Record<CollectionType, { label: string; ri: string }> = {
  base: { label: "Base", ri: "ri-folder-2-line" },
  view: { label: "Vista", ri: "ri-table-line" },
};

// ---- writes: repo for a live collection, local for a net-new draft ----------

function patchField(f: SchemaField, partial: Partial<SchemaField>): void {
  error.value = null;
  if (props.isNew) {
    Object.assign(f, partial);
    return;
  }
  repo.updateField(props.col.key, f.id, partial).mapErr(fail);
}

function patchCol(partial: Partial<SchemaCollection>): void {
  error.value = null;
  if (props.isNew) {
    Object.assign(props.col, partial);
    return;
  }
  repo.updateCollection(props.col.key, partial).mapErr(fail);
}

function defaultsFor(type: FieldType): NewFieldInput {
  return {
    key: "",
    label: "",
    type,
    required: false,
    inList: true,
    inForm: true,
    defaultValue: type === "boolean" ? false : null,
    options: [],
    ref: null,
    maxSelect: 1,
    min: null,
  };
}

/** Auto-name a draft's next custom field (`field`, `field2`, …), PB-style. */
function nextDraftKey(col: SchemaCollection): string {
  let n = col.fields.filter((f) => f.key.startsWith("field")).length + 1;
  let name = n === 1 ? "field" : `field${n}`;
  while (col.fields.some((f) => f.key === name)) name = `field${++n}`;
  return name;
}

function addField(type: FieldType): void {
  pickerOpen.value = false;
  error.value = null;
  if (props.isNew) {
    const f: SchemaField = { ...defaultsFor(type), id: fieldId(), system: false, key: nextDraftKey(props.col) };
    props.col.fields.push(f);
    justAdded.value = f.id;
    return;
  }
  repo.createField(props.col.key, defaultsFor(type)).match((f) => {
    justAdded.value = f.id;
  }, fail);
}

/** A field's editable slice (everything but its generated id / system flag),
 *  options deep-copied so a duplicate doesn't share the source's array. */
function editableSlice(f: SchemaField): NewFieldInput {
  return {
    key: f.key,
    label: f.label,
    type: f.type,
    required: f.required,
    inList: f.inList,
    inForm: f.inForm,
    defaultValue: f.defaultValue,
    options: f.options.map((o) => ({ ...o })),
    ref: f.ref,
    maxSelect: f.maxSelect,
    ...(f.listOrder !== undefined ? { listOrder: f.listOrder } : {}),
    ...(f.hint !== undefined ? { hint: f.hint } : {}),
    ...(f.placeholder !== undefined ? { placeholder: f.placeholder } : {}),
    ...(f.nullable !== undefined ? { nullable: f.nullable } : {}),
    ...(f.min !== undefined ? { min: f.min } : {}),
  };
}

function duplicate(f: SchemaField): void {
  error.value = null;
  const input: NewFieldInput = { ...editableSlice(f), key: `${f.key}_copy` };
  if (props.isNew) {
    const copy: SchemaField = { ...input, id: fieldId(), system: false, options: input.options.map((o) => ({ ...o })) };
    const i = props.col.fields.findIndex((x) => x.id === f.id);
    props.col.fields.splice(i + 1, 0, copy);
    justAdded.value = copy.id;
    return;
  }
  repo.createField(props.col.key, input).match((c) => {
    justAdded.value = c.id;
  }, fail);
}

function remove(f: SchemaField): void {
  error.value = null;
  if (props.isNew) {
    props.col.fields = props.col.fields.filter((x) => x.id !== f.id);
    return;
  }
  repo.deleteField(props.col.key, f.id).mapErr(fail);
}

// Reorder has no repo method (the contract mirrors PB's field set, which carries
// no order op); it mutates the reactive rows directly — fine on the mock, a flagged
// gap for a real backend (feeds ticket 04). Form order follows array order.
function moveField(f: SchemaField, dir: -1 | 1): void {
  const i = props.col.fields.findIndex((x) => x.id === f.id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= props.col.fields.length) return;
  const arr = [...props.col.fields];
  const [moved] = arr.splice(i, 1);
  arr.splice(j, 0, moved!);
  props.col.fields = arr;
}

// Type is chosen at creation only (PB locks it afterwards).
function setType(t: CollectionType): void {
  typeMenu.value = false;
  if (!props.isNew || props.col.type === t) return;
  props.col.type = t;
  if (t === "view") {
    if (!props.col.query) props.col.query = STARTER_VIEW_QUERY;
    tab.value = "query";
  } else {
    tab.value = "fields";
  }
}

// A saved net-new collection (base or view) has no sidebar entry yet — runtime nav
// is fog (map: Not yet specified) — but its CrudScreen is reachable at
// /coleccion/<key>, so offer a direct link to see it running.
const canOpenScreen = computed(() => !props.isNew && !props.col.system);
function openScreen(): void {
  void router.push(`/coleccion/${props.col.key}`);
}

// ---- commit -----------------------------------------------------------------

const saved = ref(false);
async function commit(): Promise<void> {
  error.value = null;
  if (!props.isNew) {
    // Existing collections apply live; nothing to persist. Flash a confirmation.
    saved.value = true;
    setTimeout(() => (saved.value = false), 1400);
    return;
  }
  const title = props.col.title.trim();
  if (!title) {
    error.value = "La colección necesita un nombre.";
    return;
  }
  const drafted = [...props.col.fields];
  const res = await repo
    .createCollection({
      key: slugify(title),
      title,
      singular: props.col.singular.trim() || title,
      icon: props.col.icon,
      type: props.col.type,
      ...(props.col.query != null ? { query: props.col.query } : {}),
    })
    .andThen((created) =>
      // Persist the drafted custom fields, one at a time, over the new collection.
      drafted.reduce(
        (acc, f) => acc.andThen(() => repo.createField(created.key, editableSlice(f)).map(() => created)),
        okAsync<SchemaCollection, RepoError>(created),
      ),
    );
  res.match((created) => emit("created", created.key), fail);
}
</script>

<template>
  <div class="editor">
    <!-- header -->
    <header class="e-head">
      <div class="name-row">
        <div class="name-wrap" :class="{ locked: col.system }">
          <i class="pre">{{ col.icon }}</i>
          <input
            :value="col.title"
            class="name-in"
            placeholder="p. ej. proveedores"
            spellcheck="false"
            :disabled="col.system"
            @input="patchCol({ title: ($event.target as HTMLInputElement).value })"
          />
          <span v-if="col.system" class="sys-lock" title="Colección del sistema"><i class="ri-lock-2-line" /> sistema</span>
        </div>
        <div class="type-pick">
          <button
            class="type-sel"
            :class="{ locked: !isNew }"
            :disabled="!isNew"
            :title="isNew ? 'Tipo de colección' : 'El tipo no se puede cambiar tras crearla'"
            @click="typeMenu = !typeMenu"
          >
            <i :class="TYPE_META[col.type].ri" /> {{ TYPE_META[col.type].label }}
            <i v-if="isNew" class="ri-arrow-drop-down-line caret" />
            <i v-else class="ri-lock-2-line caret" />
          </button>
          <div v-if="typeMenu && isNew" class="menu type-menu-list" @click="typeMenu = false">
            <button @click="setType('base')">
              <i class="ri-folder-2-line" /> Base
              <span class="tm-hint">Tabla normal, editable</span>
            </button>
            <button @click="setType('view')">
              <i class="ri-table-line" /> Vista
              <span class="tm-hint">Solo lectura, definida por SQL</span>
            </button>
          </div>
        </div>
        <div class="head-more">
          <button class="ib" title="Más" @click="headMenu = !headMenu"><i class="ri-more-line" /></button>
          <div v-if="headMenu" class="menu" @click="headMenu = false">
            <template v-if="!col.system">
              <button class="danger" @click="emit('delete')"><i class="ri-delete-bin-line" /> Eliminar</button>
            </template>
            <span v-else class="menu-note">Las colecciones del sistema no se pueden eliminar.</span>
          </div>
        </div>
      </div>

      <nav class="tabs">
        <template v-if="isView">
          <button class="tab" :class="{ active: tab === 'query' }" @click="tab = 'query'">Query</button>
          <button class="tab" :class="{ active: tab === 'fields' }" @click="tab = 'fields'">
            Campos <span class="tab-n">{{ viewFields.length }}</span>
          </button>
          <button class="tab" :class="{ active: tab === 'hooks' }" @click="tab = 'hooks'">
            Hooks <span class="tab-n">{{ activeHooksCount }}</span>
          </button>
        </template>
        <template v-else>
          <button
            v-if="col.system && shippedSystem.length"
            class="tab"
            :class="{ active: tab === 'system' }"
            @click="tab = 'system'"
          >
            Campos
          </button>
          <button class="tab" :class="{ active: tab === 'fields' }" @click="tab = 'fields'">
            Campos personalizados <span class="tab-n">{{ activeCustomCount }}</span>
          </button>
          <button class="tab" :class="{ active: tab === 'hooks' }" @click="tab = 'hooks'">
            Hooks <span class="tab-n">{{ activeHooksCount }}</span>
          </button>
        </template>
      </nav>
    </header>

    <!-- body -->
    <div class="e-body">
      <div v-if="error" class="err"><i class="ri-error-warning-line" /> {{ error }}</div>

      <!-- view collection (ticket 06): the SQL SELECT that defines it -->
      <template v-if="isView && tab === 'query'">
        <div class="sys-intro">
          <i class="ri-table-line" />
          <span>Colección de tipo <b>Vista</b>: solo lectura. Sus filas y campos se generan a partir
            de esta consulta <b>SQL SELECT</b> (agregaciones, joins, cualquier consulta).</span>
        </div>
        <label class="q-label">Consulta</label>
        <textarea
          :value="col.query"
          class="q-sql"
          spellcheck="false"
          rows="12"
          placeholder="SELECT id, name, … FROM …"
          @input="patchCol({ query: ($event.target as HTMLTextAreaElement).value })"
        ></textarea>
        <div class="q-derived">
          <b>{{ viewFields.length }}</b> campos derivados:
          <code v-for="f in viewFields" :key="f.id">{{ f.key }}</code>
          <span v-if="!viewFields.length" class="q-none">— escribe un SELECT válido</span>
        </div>
      </template>

      <!-- view: the derived fields, read-only (regenerated from the query) -->
      <template v-else-if="isView && tab === 'fields'">
        <div class="sys-intro">
          <i class="ri-lock-2-line" />
          <span>Campos <b>derivados de la consulta</b> (solo lectura). Para cambiarlos, edita el SQL
            en la pestaña <b>Query</b>.</span>
        </div>
        <table class="sys-cfg">
          <thead><tr><th class="c-field">Campo</th><th>Tipo</th></tr></thead>
          <tbody>
            <tr v-for="f in viewFields" :key="f.id">
              <td class="c-field">
                <span class="chip"><i :class="typeMeta(f.type).ri" /></span>
                <span class="cf-key">{{ f.key }}</span>
                <span v-if="f.required" class="cf-req" title="Obligatorio">*</span>
              </td>
              <td class="cf-type">{{ typeMeta(f.type).label }}</td>
            </tr>
          </tbody>
        </table>
        <p v-if="!viewFields.length" class="custom-empty">La consulta no devuelve campos todavía.</p>
      </template>

      <!-- system fields: locked identity, but you configure list / form / default -->
      <template v-else-if="tab === 'system'">
        <div class="sys-intro">
          <i class="ri-lock-2-line" />
          <span>Estos campos los necesita el TPV: su <b>nombre y tipo no se pueden cambiar</b>, pero sí
            si aparecen en el <b>listado</b>, en el <b>formulario</b> y su <b>valor por defecto</b>.</span>
        </div>
        <table class="sys-cfg">
          <thead>
            <tr>
              <th class="c-field">Campo</th>
              <th class="c-flag">En lista</th>
              <th class="c-flag">En formulario</th>
              <th class="c-def">Valor por defecto</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="f in shippedSystem" :key="f.id">
              <td class="c-field">
                <span class="chip"><i :class="typeMeta(f.type).ri" /></span>
                <span class="cf-key">{{ f.key }}</span>
                <span v-if="f.required" class="cf-req" title="Obligatorio">*</span>
                <span class="cf-type">{{ typeMeta(f.type).label }}</span>
              </td>
              <td class="c-flag">
                <input
                  type="checkbox"
                  :checked="f.inList"
                  @change="patchField(f, { inList: ($event.target as HTMLInputElement).checked })"
                />
              </td>
              <td class="c-flag">
                <input
                  type="checkbox"
                  :checked="f.inForm"
                  @change="patchField(f, { inForm: ($event.target as HTMLInputElement).checked })"
                />
              </td>
              <td class="c-def"><DefaultValueInput :field="f" @update="patchField(f, { defaultValue: $event })" /></td>
            </tr>
          </tbody>
        </table>
      </template>

      <!-- custom fields: the additive, fully-editable ones -->
      <template v-else-if="tab === 'fields'">
        <div v-if="col.system" class="sys-banner">
          <i class="ri-lock-2-line" />
          <span>Aquí <b>añades tus campos personalizados</b>; los campos que necesita el TPV se
            configuran en la pestaña <b>«Campos»</b>.</span>
        </div>

        <SchemaFieldRow
          v-for="(f, i) in customFields"
          :key="f.id"
          :field="f"
          :collections="choices"
          :index="i"
          :count="customFields.length"
          :default-open="f.id === justAdded"
          :patch="(p) => patchField(f, p)"
          @move="(d) => moveField(f, d)"
          @remove="remove(f)"
          @duplicate="duplicate(f)"
        />

        <p v-if="!customFields.length" class="custom-empty">
          Todavía no hay campos personalizados{{ col.system ? " en esta colección" : "" }}. Añade el primero.
        </p>

        <div class="picker">
          <button class="new-field" @click="pickerOpen = !pickerOpen">
            <i class="ri-add-line" /> Nuevo campo
          </button>
          <div v-if="pickerOpen" class="type-menu" @mouseleave="pickerOpen = false">
            <button v-for="t in FIELD_TYPES" :key="t.type" @click="addField(t.type)">
              <i :class="t.ri" /> {{ t.label }}
            </button>
          </div>
        </div>
      </template>

      <!-- hooks: validated stub -->
      <div v-else class="hooks-stub">
        <i class="ri-flow-chart" />
        <p>
          <b>Hooks de {{ col.title || "la entidad" }}</b><br />
          Aquí podrás editar los hooks (lógica al crear / actualizar / eliminar registros).
          <span>Lo planificaremos más adelante.</span>
        </p>
      </div>
    </div>

    <!-- footer -->
    <footer class="e-foot">
      <span class="foot-hint">
        <template v-if="isNew">Rellena el nombre y los campos, luego crea la colección.</template>
        <template v-else-if="saved"><i class="ri-check-line" /> Cambios aplicados</template>
        <template v-else>Los cambios se aplican al instante.</template>
      </span>
      <div class="sp" />
      <button v-if="canOpenScreen" class="btn ghost" @click="openScreen">
        <i class="ri-external-link-line" /> Abrir pantalla
      </button>
      <button v-if="isNew" class="btn primary" @click="commit">Crear colección</button>
      <button v-else class="btn ghost" @click="commit">Hecho</button>
    </footer>
  </div>
</template>

<style scoped>
.editor { height: 100%; min-height: 0; display: flex; flex-direction: column; }

/* header */
.e-head { padding: 14px 18px 0; border-bottom: 1px solid var(--line); flex: none; }
.name-row { display: flex; align-items: center; gap: 10px; }
.name-wrap { flex: 1; display: flex; align-items: center; border: 1px solid var(--line); border-radius: 9px; background: var(--bg); height: 42px; padding-left: 12px; }
.name-wrap.locked { background: var(--panel-2); }
.name-wrap .pre { font-style: normal; font-size: 18px; margin-right: 6px; }
.name-in { flex: 1; border: none; background: transparent; font: inherit; font-size: 16px; font-weight: 750; padding: 0 10px; color: inherit; outline: none; letter-spacing: -0.01em; }
.name-in:disabled { color: var(--ink); }
.sys-lock { display: inline-flex; align-items: center; gap: 4px; margin-right: 10px; font-size: 11px; font-weight: 700; color: var(--faint); white-space: nowrap; }
.sys-lock i { font-size: 13px; }
.type-pick { position: relative; }
.type-sel { display: flex; align-items: center; gap: 7px; height: 42px; padding: 0 12px; border: 1px solid var(--line); border-radius: 9px; background: var(--bg); font: inherit; font-size: 14px; font-weight: 600; color: var(--muted); cursor: pointer; }
.type-sel:not(.locked):hover { border-color: var(--line-strong); }
.type-sel.locked { cursor: not-allowed; background: var(--panel-2); }
.type-sel .caret { font-size: 18px; margin-left: 2px; }
.type-menu-list { min-width: 250px; }
.type-menu-list .tm-hint { margin-left: auto; font-size: 11px; color: var(--faint); font-weight: 500; }
.head-more { position: relative; }
.menu-note { display: block; padding: 8px 10px; font-size: 12px; color: var(--faint); max-width: 180px; line-height: 1.4; }

.tabs { display: flex; gap: 2px; margin-top: 14px; }
.tab { font: inherit; font-size: 14px; font-weight: 650; color: var(--muted); background: transparent; border: none; padding: 10px 16px; cursor: pointer; border-bottom: 2px solid transparent; margin-bottom: -1px; }
.tab:hover { color: var(--ink); }
.tab.active { color: var(--accent); border-bottom-color: var(--accent); }
.tab-n { font-size: 11px; font-weight: 700; background: var(--panel-2); color: var(--muted); border-radius: 999px; padding: 1px 7px; margin-left: 3px; }
.tab.active .tab-n { background: var(--accent-soft); color: var(--accent); }

/* body */
.e-body { padding: 16px 18px; overflow-y: auto; flex: 1; min-height: 0; }
.err { display: flex; align-items: center; gap: 8px; padding: 10px 12px; margin-bottom: 14px; border-radius: 9px; background: var(--danger-soft); color: var(--danger); font-size: 13px; font-weight: 600; }
.sys-banner { display: flex; align-items: flex-start; gap: 9px; padding: 10px 12px; margin-bottom: 14px; border-radius: 9px; background: var(--accent-soft); color: var(--muted); font-size: 12.5px; line-height: 1.45; }
.sys-banner i { font-size: 15px; color: var(--accent); margin-top: 1px; flex: none; }
.sys-banner b { color: var(--ink); }

.custom-empty { margin: 2px 2px 10px; padding: 18px; text-align: center; font-size: 13px; color: var(--faint); background: var(--panel-2); border-radius: 9px; }

.sys-intro { display: flex; align-items: flex-start; gap: 9px; padding: 10px 12px; margin-bottom: 14px; border-radius: 9px; background: var(--panel-2); color: var(--muted); font-size: 12.5px; line-height: 1.45; }
.sys-intro i { font-size: 15px; color: var(--faint); margin-top: 1px; flex: none; }
.sys-intro b { color: var(--ink); }

/* query tab (view collections, ticket 06) */
.q-label { display: block; font-size: 11px; font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase; color: var(--faint); margin: 4px 2px 6px; }
.q-sql { width: 100%; font-family: ui-monospace, monospace; font-size: 13px; line-height: 1.5; padding: 12px 14px; border: 1px solid var(--line); border-radius: 9px; background: var(--bg); color: inherit; resize: vertical; }
.q-sql:focus { outline: none; border-color: var(--accent); }
.q-derived { margin-top: 12px; font-size: 12.5px; color: var(--muted); display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.q-derived code { font-family: ui-monospace, monospace; font-size: 12px; background: var(--panel-2); border-radius: 6px; padding: 2px 7px; color: var(--ink); }
.q-none { color: var(--faint); }

.sys-cfg { width: 100%; border-collapse: collapse; font-size: 13px; }
.sys-cfg thead th { text-align: left; font-size: 10.5px; font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase; color: var(--faint); padding: 6px 10px; border-bottom: 1px solid var(--line); white-space: nowrap; }
.sys-cfg .c-flag { width: 1%; text-align: center; white-space: nowrap; padding-left: 14px; padding-right: 14px; }
.sys-cfg .c-def { width: 180px; }
.sys-cfg tbody td { padding: 7px 10px; border-bottom: 1px solid color-mix(in srgb, var(--line) 55%, transparent); vertical-align: middle; }
.sys-cfg tbody tr:last-child td { border-bottom: none; }
.sys-cfg .c-field { display: flex; align-items: center; gap: 8px; }
.sys-cfg .chip { width: 24px; height: 24px; border-radius: 6px; display: grid; place-items: center; flex: none; background: var(--panel); color: var(--muted); font-size: 14px; border: 1px solid var(--line); }
.sys-cfg .cf-key { font-family: ui-monospace, monospace; font-weight: 600; font-size: 13px; }
.sys-cfg .cf-req { color: var(--danger); font-weight: 700; }
.sys-cfg .cf-type { font-size: 11px; color: var(--faint); margin-left: 2px; }
.sys-cfg .c-flag input { width: 16px; height: 16px; }

.picker { position: relative; margin: 8px 0; }
.new-field { width: 100%; display: flex; align-items: center; justify-content: center; gap: 8px; font: inherit; font-size: 14px; font-weight: 650; color: var(--muted); background: transparent; border: 1px dashed var(--line-strong); border-radius: 8px; padding: 11px; cursor: pointer; }
.new-field:hover { color: var(--accent); border-color: var(--accent); }
.type-menu { position: absolute; top: calc(100% + 6px); left: 0; right: 0; z-index: 30; background: var(--panel); border: 1px solid var(--line); border-radius: 10px; padding: 6px; display: grid; grid-template-columns: 1fr 1fr; gap: 2px; box-shadow: 0 20px 50px -14px color-mix(in srgb, var(--ink) 55%, transparent); }
.type-menu button { display: flex; align-items: center; gap: 10px; font: inherit; font-size: 13px; font-weight: 550; text-align: left; padding: 9px 11px; border: none; border-radius: 7px; background: transparent; color: inherit; cursor: pointer; }
.type-menu button:hover { background: var(--accent-soft); color: var(--ink); }
.type-menu i { font-size: 17px; color: var(--muted); width: 18px; text-align: center; }
.type-menu button:hover i { color: var(--accent); }

.hooks-stub { display: flex; flex-direction: column; align-items: center; gap: 14px; padding: 60px 20px; color: var(--faint); text-align: center; }
.hooks-stub i { font-size: 38px; }
.hooks-stub p { margin: 0; font-size: 14px; line-height: 1.6; }
.hooks-stub b { color: var(--muted); }
.hooks-stub span { display: block; margin-top: 6px; font-size: 12px; }

/* footer */
.e-foot { display: flex; align-items: center; gap: 12px; padding: 12px 18px; border-top: 1px solid var(--line); background: var(--panel); flex: none; }
.foot-hint { font-size: 12px; color: var(--faint); display: inline-flex; align-items: center; gap: 5px; }
.sp { flex: 1; }
.btn { font: inherit; font-size: 14px; font-weight: 700; border-radius: 9px; padding: 10px 16px; cursor: pointer; border: none; color: inherit; }
.btn.primary { background: var(--accent); color: var(--accent-ink); }
.btn.primary:hover { filter: brightness(1.04); }
.btn.ghost { background: var(--panel-2); }
.btn.ghost:hover { filter: brightness(0.98); }

/* menus */
.ib { width: 34px; height: 34px; border-radius: 8px; border: 1px solid var(--line); background: var(--bg); color: var(--muted); cursor: pointer; font-size: 18px; display: grid; place-items: center; }
.ib:hover { border-color: var(--line-strong); background: var(--panel-2); }
.menu { position: absolute; right: 0; top: calc(100% + 6px); z-index: 40; min-width: 180px; background: var(--panel); border: 1px solid var(--line); border-radius: 10px; padding: 5px; box-shadow: 0 16px 40px -12px color-mix(in srgb, var(--ink) 55%, transparent); }
.menu button { width: 100%; display: flex; align-items: center; gap: 9px; font: inherit; font-size: 13px; text-align: left; padding: 8px 10px; border: none; border-radius: 7px; background: transparent; color: inherit; cursor: pointer; }
.menu button:hover { background: var(--panel-2); }
.menu button.danger { color: var(--danger); }
.menu i { font-size: 15px; }
</style>
