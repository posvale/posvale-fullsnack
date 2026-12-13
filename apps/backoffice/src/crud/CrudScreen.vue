<script setup lang="ts">
// The one generic CRUD screen for all five `auto` config collections (ticket 06),
// laid out as master/detail (ticket 09): a narrow list on the left — main field +
// buscar + Nuevo — and the edit form in the right pane when a row is selected. It
// resolves its descriptor from the current route path, renders the list from the
// module's generated composable, and creates / updates / deletes rows against the
// mock layer via neverthrow. No modal: the detail form lives in the pane, and a
// modifier group's child options (ticket 07) render inline inside that pane. This
// is the backoffice's stand-in for the list+detail views a real `uaikit generate`
// would emit; when the generator exists it replaces this file behind the same
// route, and nothing else moves.
//
// Shell-swap (wayfinder #13): the two panes are now the dashboard-vue template's
// resizable master/detail — two sibling `UDashboardPanel`s (the inbox.vue
// pattern, chosen over the single-pane `ScreenPanel` in #5). The master pane is
// `resizable`; its navbar holds the title + count + Nuevo, its toolbar the search;
// the detail pane's navbar holds the record title + save/delete actions. The old
// hand-tuned `.md-view`/`.page-head`/`.md-grid` chrome is retired; the list/form
// body styling keeps the @repo/ui brand tokens (repointed onto `--ui-*` by #9).
import { computed, reactive, ref, shallowRef, watch } from "vue";
import { useRoute } from "vue-router";
import { deriveDescriptorByPath, deriveDescriptorByKey } from "./schema/derive";
import { centsToEuros } from "./money";
import CrudFields from "./CrudFields.vue";
import type { CrudColumn, CrudDescriptor, CrudField, CrudRepo, CrudRow } from "./types";

const route = useRoute();
// The descriptor is DERIVED from the reactive schema store (ticket 01), not read
// from a static map: editing a collection's fields re-derives its columns/form and
// the screen re-renders. Row DATA still comes from the descriptor's `useRepo`.
const descriptor = computed<CrudDescriptor | undefined>(
  () => deriveDescriptorByPath(route.path),
);
// A `view` collection is read-only (ticket 06): its rows come from SQL, so the
// screen drops every write affordance and shows the detail form disabled.
const readOnly = computed(() => descriptor.value?.readOnly === true);

// The active collection's repo, plus a repo per distinct `ref` target so id
// columns/fields can show (and pick) a related row's name. Rebuilt whenever the
// route — and thus the descriptor — changes, since all five share this component.
const repo = shallowRef<CrudRepo | null>(null);
const refRepos = shallowRef<Record<string, CrudRepo>>({});
// The master-detail child collection's repo (e.g. a group's options), when the
// descriptor declares `children`. Loaded once alongside the main repo.
const childRepo = shallowRef<CrudRepo | null>(null);

function refKeys(d: CrudDescriptor): string[] {
  const fromCols = d.columns.filter((c) => c.kind === "ref" && c.ref).map((c) => c.ref!);
  const fromFields = d.fields.filter((f) => f.type === "ref" && f.ref).map((f) => f.ref!);
  return [...new Set([...fromCols, ...fromFields])];
}

async function load(d: CrudDescriptor): Promise<void> {
  resetDetail();
  query.value = "";
  const main = d.useRepo();
  const refs: Record<string, CrudRepo> = {};
  for (const key of refKeys(d)) {
    const rd = deriveDescriptorByKey(key);
    if (rd) refs[key] = rd.useRepo();
  }
  const child = d.children ? d.children.useRepo() : null;
  repo.value = main;
  refRepos.value = refs;
  childRepo.value = child;
  await Promise.all([
    main.list(),
    ...Object.values(refs).map((r) => r.list()),
    ...(child ? [child.list()] : []),
  ]);
}

const rows = computed<CrudRow[]>(() => {
  const items = repo.value?.items.value ?? [];
  const d = descriptor.value;
  return d?.sort ? [...items].sort(d.sort) : items;
});

// ---- master list: main field, buscar, subtitle -----------------------------

const query = ref("");

/** The row's main field — the descriptor's `refLabel` ("campo principal"). */
function primary(row: CrudRow): string {
  const d = descriptor.value;
  return d ? String(row[d.refLabel] ?? "—") : "—";
}

const filteredRows = computed<CrudRow[]>(() => {
  const q = query.value.trim().toLocaleLowerCase("es");
  if (!q) return rows.value;
  return rows.value.filter((row) => primary(row).toLocaleLowerCase("es").includes(q));
});

// A compact secondary line for a list row: the first couple of telling columns
// (badges / refs / short text — never the main field, colour, or bare numbers)
// so a row reads "Cocina · Red" without a whole table in the narrow column.
function rowSubtitle(row: CrudRow): string {
  const d = descriptor.value;
  if (!d) return "";
  const parts: string[] = [];
  for (const col of d.columns) {
    if (col.key === d.refLabel) continue;
    if (col.kind === "color" || col.kind === "number" || col.kind === "money") continue;
    let v = "";
    if (col.kind === "badge") v = badge(col, row[col.key]).label;
    else if (col.kind === "ref") v = refCell(col, row[col.key]);
    else if (col.kind === "boolean") v = row[col.key] ? col.label : "";
    else v = row[col.key] == null || row[col.key] === "" ? "" : String(row[col.key]);
    if (v && v !== "—") parts.push(v);
    if (parts.length >= 2) break;
  }
  return parts.join(" · ");
}

// id → display label, per ref target (e.g. printer_id → "Cocina").
const refLabels = computed<Record<string, Map<string, string>>>(() => {
  const out: Record<string, Map<string, string>> = {};
  for (const [key, r] of Object.entries(refRepos.value)) {
    const label = deriveDescriptorByKey(key)?.refLabel ?? "name";
    out[key] = new Map(r.items.value.map((row) => [row.id, String(row[label] ?? "—")]));
  }
  return out;
});

// The choices for a `ref` field's select — the related collection's rows.
function refOptions(fieldRef: string): { value: string; label: string }[] {
  const r = refRepos.value[fieldRef];
  const label = deriveDescriptorByKey(fieldRef)?.refLabel ?? "name";
  return (r?.items.value ?? []).map((row) => ({ value: row.id, label: String(row[label] ?? "—") }));
}

function badge(col: CrudColumn, value: unknown) {
  const opt = col.options?.find((o) => o.value === String(value));
  return { label: opt?.label ?? String(value ?? "—"), tone: opt?.tone ?? "muted" };
}
function refCell(col: CrudColumn, value: unknown): string {
  return refLabels.value[col.ref ?? ""]?.get(String(value)) ?? "—";
}
function moneyCell(value: unknown): string {
  return value == null ? "—" : `${centsToEuros(Number(value))} €`;
}

const countText = computed(() => {
  const d = descriptor.value;
  const n = rows.value.length;
  if (!d) return "";
  const noun = n === 1 ? d.singular : d.plural;
  return `${n} ${noun}`;
});

// ---- detail pane: create / edit --------------------------------------------

type Mode = { kind: "new" } | { kind: "edit"; id: string };
const selection = ref<Mode | null>(null);
const draft = reactive<Record<string, unknown>>({});
const fieldErrors = reactive<Record<string, string>>({});
const saveError = ref<string | null>(null);
const saving = ref(false);

// Remounts CrudFields (and its money buffer) when the edited record changes, so
// switching rows reseeds the form instead of reusing the previous inputs.
const formKey = computed(() =>
  selection.value ? (selection.value.kind === "new" ? "new" : selection.value.id) : "none",
);

const detailTitle = computed(() => {
  const d = descriptor.value;
  const sel = selection.value;
  if (!d || !sel) return "";
  if (sel.kind === "new") {
    return `${d.gender === "f" ? "Nueva" : "Nuevo"} ${d.singular}`;
  }
  const row = rows.value.find((r) => r.id === sel.id);
  return row ? primary(row) : `Editar ${d.singular}`;
});

function resetErrors(): void {
  for (const k of Object.keys(fieldErrors)) delete fieldErrors[k];
  saveError.value = null;
}

function resetDetail(): void {
  selection.value = null;
  childMode.value = null;
  resetErrors();
}

function openNew(): void {
  const d = descriptor.value;
  if (!d) return;
  resetErrors();
  childMode.value = null;
  Object.assign(draft, d.blank());
  selection.value = { kind: "new" };
}

function openEdit(row: CrudRow): void {
  const d = descriptor.value;
  if (!d) return;
  resetErrors();
  childMode.value = null;
  for (const f of d.fields) draft[f.key] = row[f.key] ?? null;
  selection.value = { kind: "edit", id: row.id };
}

// Coerce a draft to its collection's write surface, collecting per-field errors
// into `errors`. Shared by the main editor and the master-detail child editor.
// money → cents (already stored as a number by CrudFields); nullable/optional
// numbers empty → null; empty nullable text → null; everything else trims.
function buildPayloadFor(
  fields: CrudField[],
  src: Record<string, unknown>,
  errors: Record<string, string>,
): Record<string, unknown> | null {
  for (const k of Object.keys(errors)) delete errors[k];
  const payload: Record<string, unknown> = {};
  for (const f of fields) {
    const raw = src[f.key];
    if (f.type === "money") {
      payload[f.key] = Number(raw) || 0;
    } else if (f.type === "number") {
      if (raw === "" || raw == null) {
        if (f.required) errors[f.key] = "Indica un número.";
        payload[f.key] = f.nullable && !f.required ? null : 0;
      } else {
        const n = Number(raw);
        if (Number.isNaN(n)) errors[f.key] = "Indica un número.";
        else if (f.min != null && n < f.min) errors[f.key] = `Mínimo ${f.min}.`;
        payload[f.key] = Number.isNaN(n) ? 0 : n;
      }
    } else if (f.type === "boolean") {
      payload[f.key] = Boolean(raw);
    } else {
      const s = String(raw ?? "").trim();
      if (!s && f.required) errors[f.key] = "Obligatorio.";
      payload[f.key] = !s && f.nullable ? null : s;
    }
  }
  return Object.keys(errors).length ? null : payload;
}

async function save(): Promise<void> {
  const d = descriptor.value;
  const r = repo.value;
  const m = selection.value;
  if (!d || !r || !m) return;
  const payload = buildPayloadFor(d.fields, draft, fieldErrors);
  saveError.value = null;
  if (!payload) return;
  saving.value = true;
  const op = m.kind === "new" ? r.create(payload) : r.update(m.id, payload);
  const result = await op;
  await result.match(
    async (savedRow) => {
      await r.list();
      saving.value = false;
      // Stay on the record: a new one moves into edit mode so its children (and
      // further edits) can be managed without leaving the detail pane.
      if (m.kind === "new") openEdit(savedRow);
    },
    (e) => {
      saving.value = false;
      saveError.value = e.message;
    },
  );
}

async function remove(): Promise<void> {
  const d = descriptor.value;
  const r = repo.value;
  const m = selection.value;
  if (!d || !r || !m || m.kind !== "edit") return;
  const article = d.gender === "f" ? "esta" : "este";
  if (!window.confirm(`¿Eliminar ${article} ${d.singular}?`)) return;
  saving.value = true;
  const result = await r.remove(m.id);
  await result.match(
    async () => {
      await r.list();
      saving.value = false;
      resetDetail();
    },
    (e) => {
      saving.value = false;
      saveError.value = e.message;
    },
  );
}

// ---- master-detail child editor (e.g. a modifier group's options) ----------
// Only meaningful while editing an existing parent row (a child needs the saved
// parent's id as its foreign key). Rendered INLINE in the detail pane (ticket 09
// retired the modal-in-modal): the child list sits in the pane and an edited /
// new option opens its form in place, with the same generic CrudFields.

const parentId = computed(() =>
  selection.value?.kind === "edit" ? selection.value.id : null,
);

const childRows = computed<CrudRow[]>(() => {
  const d = descriptor.value;
  const id = parentId.value;
  if (!d?.children || !childRepo.value || !id) return [];
  const fk = d.children.foreignKey;
  const scoped = childRepo.value.items.value.filter((row) => row[fk] === id);
  return d.children.sort ? [...scoped].sort(d.children.sort) : scoped;
});

type ChildMode = { kind: "new" } | { kind: "edit"; id: string };
const childMode = ref<ChildMode | null>(null);
const childDraft = reactive<Record<string, unknown>>({});
const childErrors = reactive<Record<string, string>>({});
const childSaveError = ref<string | null>(null);
const childSaving = ref(false);

const isChildNew = computed(() => childMode.value?.kind === "new");
function isChildEditing(id: string): boolean {
  return childMode.value?.kind === "edit" && childMode.value.id === id;
}

function resetChildErrors(): void {
  for (const k of Object.keys(childErrors)) delete childErrors[k];
  childSaveError.value = null;
}

function openChildNew(): void {
  const c = descriptor.value?.children;
  if (!c) return;
  resetChildErrors();
  for (const k of Object.keys(childDraft)) delete childDraft[k];
  Object.assign(childDraft, c.blank());
  childMode.value = { kind: "new" };
}

function openChildEdit(row: CrudRow): void {
  const c = descriptor.value?.children;
  if (!c) return;
  resetChildErrors();
  for (const f of c.fields) childDraft[f.key] = row[f.key] ?? null;
  childMode.value = { kind: "edit", id: row.id };
}

function closeChild(): void {
  childMode.value = null;
  resetChildErrors();
}

async function saveChild(): Promise<void> {
  const c = descriptor.value?.children;
  const cr = childRepo.value;
  const cm = childMode.value;
  const pid = parentId.value;
  if (!c || !cr || !cm || !pid) return;
  const payload = buildPayloadFor(c.fields, childDraft, childErrors);
  childSaveError.value = null;
  if (!payload) return;
  payload[c.foreignKey] = pid; // bind the child to its parent
  childSaving.value = true;
  const op = cm.kind === "new" ? cr.create(payload) : cr.update(cm.id, payload);
  const result = await op;
  await result.match(
    async () => {
      await cr.list();
      childSaving.value = false;
      closeChild();
    },
    (e) => {
      childSaving.value = false;
      childSaveError.value = e.message;
    },
  );
}

async function removeChild(): Promise<void> {
  const c = descriptor.value?.children;
  const cr = childRepo.value;
  const cm = childMode.value;
  if (!c || !cr || !cm || cm.kind !== "edit") return;
  const article = c.gender === "f" ? "esta" : "este";
  if (!window.confirm(`¿Eliminar ${article} ${c.singular}?`)) return;
  childSaving.value = true;
  const result = await cr.remove(cm.id);
  await result.match(
    async () => {
      await cr.list();
      childSaving.value = false;
      closeChild();
    },
    (e) => {
      childSaving.value = false;
      childSaveError.value = e.message;
    },
  );
}

// A compact one-line summary of a child row for its list — the labelled columns
// joined, so options read like "Extra jamón · 2,00 €" without a nested table.
function childSummary(row: CrudRow): string {
  const c = descriptor.value?.children;
  if (!c) return "";
  return c.columns
    .filter((col) => col.key !== "name") // the name is shown on the left already
    .map((col) => {
      const v = row[col.key];
      if (col.kind === "money") return v ? moneyCell(v) : "";
      if (col.kind === "number") return v ? `${v} %` : "";
      if (col.kind === "boolean") return v ? col.label : "";
      return v == null || v === "" ? "" : String(v);
    })
    .filter(Boolean)
    .join(" · ");
}

// Reload (rebuild repos, reset the detail pane) only when the COLLECTION changes —
// keyed on its identity, not the descriptor object. The descriptor re-derives on
// every schema edit (ticket 01), so watching the object itself would reset the
// form on each keystroke; watching the key lets field edits re-render the
// list/form in place while the open record stays put. Registered last so the
// immediate run sees the selection/error refs above initialized.
const collectionKey = computed(() => descriptor.value?.key);
watch(
  collectionKey,
  () => {
    const d = descriptor.value;
    if (d) void load(d);
  },
  { immediate: true },
);
</script>

<template>
  <template v-if="descriptor">
    <!-- MASTER: the resizable list pane — the dashboard-vue inbox.vue master/detail
         (#5): narrow list, buscar in the toolbar, + Nuevo in the navbar. -->
    <UDashboardPanel
      id="crud-master"
      :default-size="24"
      :min-size="18"
      :max-size="34"
      resizable
      :ui="{ body: 'p-0' }"
    >
      <template #header>
        <UDashboardNavbar :title="descriptor.title">
          <template #trailing>
            <UBadge :label="countText" color="neutral" variant="subtle" size="sm" />
          </template>
          <template v-if="!readOnly" #right>
            <UButton icon="i-lucide-plus" color="primary" size="sm" @click="openNew">
              {{ descriptor.gender === "f" ? "Nueva" : "Nuevo" }}
            </UButton>
          </template>
        </UDashboardNavbar>

        <UDashboardToolbar>
          <UInput
            v-model="query"
            icon="i-lucide-search"
            :placeholder="`Buscar ${descriptor.plural}…`"
            size="sm"
            class="w-full"
          />
        </UDashboardToolbar>
      </template>

      <template #body>
        <p v-if="rows.length === 0" class="master-empty">
          Todavía no hay {{ descriptor.plural }}.
        </p>
        <p v-else-if="filteredRows.length === 0" class="master-empty">
          Nada coincide con «{{ query }}».
        </p>
        <ul v-else class="master-list">
          <li v-for="row in filteredRows" :key="row.id">
            <button
              class="mrow"
              :aria-selected="selection?.kind === 'edit' && selection.id === row.id"
              @click="openEdit(row)"
            >
              <span class="mrow-text">
                <span class="mrow-main">
                  <span
                    v-if="descriptor.columns.some((c) => c.kind === 'color')"
                    class="swatch-dot"
                    :style="{ background: (row.color as string) ?? 'var(--line-strong)' }"
                  />
                  {{ primary(row) }}
                </span>
                <span v-if="rowSubtitle(row)" class="mrow-sub">{{ rowSubtitle(row) }}</span>
              </span>
              <span class="mrow-go">›</span>
            </button>
          </li>
        </ul>
      </template>
    </UDashboardPanel>

    <!-- DETAIL: the selected row's form, in the second pane. `:toggle="false"` so
         only the master navbar carries the sidebar-collapse (inbox/InboxMail). -->
    <UDashboardPanel id="crud-detail">
      <template v-if="selection" #header>
        <UDashboardNavbar :title="detailTitle" :toggle="false">
          <template #right>
            <template v-if="readOnly">
              <UButton color="neutral" variant="ghost" size="sm" @click="resetDetail">
                Cerrar
              </UButton>
            </template>
            <template v-else>
              <UButton
                v-if="selection.kind === 'edit'"
                color="error"
                variant="ghost"
                size="sm"
                :disabled="saving"
                @click="remove"
              >
                Eliminar
              </UButton>
              <UButton color="neutral" variant="ghost" size="sm" :disabled="saving" @click="resetDetail">
                Cancelar
              </UButton>
              <UButton color="primary" size="sm" :loading="saving" @click="save">
                Guardar
              </UButton>
            </template>
          </template>
        </UDashboardNavbar>
      </template>

      <template #body>
        <!-- nothing selected: the empty-state prompt -->
        <div v-if="!selection" class="detail-empty">
          <template v-if="readOnly">
            <p>Vista de solo lectura. Selecciona una fila de la lista para ver sus valores.</p>
          </template>
          <template v-else>
            <p>Selecciona {{ descriptor.gender === "f" ? "una" : "un" }} {{ descriptor.singular }}
              de la lista para editarl{{ descriptor.gender === "f" ? "a" : "o" }},
              o crea {{ descriptor.gender === "f" ? "una nueva" : "uno nuevo" }}.</p>
            <UButton icon="i-lucide-plus" color="neutral" variant="subtle" @click="openNew">
              {{ descriptor.gender === "f" ? "Nueva" : "Nuevo" }} {{ descriptor.singular }}
            </UButton>
          </template>
        </div>

        <!-- a record open: its form (+ inline children), in place -->
        <div v-else class="detail-body">
          <div class="form-grid">
            <CrudFields
              :key="formKey"
              :fields="descriptor.fields"
              :draft="draft"
              :errors="fieldErrors"
              :ref-options="refOptions"
              :readonly="readOnly"
            />
          </div>

          <!-- master-detail: the row's child collection (e.g. a group's options),
               inline in the pane — no modal (ticket 09). -->
          <div v-if="descriptor.children" class="children">
            <div class="children-head">
              <span>{{ descriptor.children.title }}</span>
              <UButton
                v-if="selection.kind === 'edit' && !childMode"
                icon="i-lucide-plus"
                color="primary"
                variant="soft"
                size="xs"
                @click="openChildNew"
              >
                {{ descriptor.children.gender === "f" ? "Nueva" : "Nuevo" }}
                {{ descriptor.children.singular }}
              </UButton>
            </div>

            <p v-if="selection.kind === 'new'" class="hint">
              Guarda {{ descriptor.gender === "f" ? "la" : "el" }} {{ descriptor.singular }}
              para añadir {{ descriptor.children.plural }}.
            </p>
            <template v-else>
              <p v-if="childRows.length === 0 && !isChildNew" class="hint">
                Sin {{ descriptor.children.plural }} todavía.
              </p>
              <ul class="child-list">
                <template v-for="c in childRows" :key="c.id">
                  <li v-if="!isChildEditing(c.id)" class="child-row" @click="openChildEdit(c)">
                    <span class="child-name">{{ c.name }}</span>
                    <span class="child-meta">{{ childSummary(c) }}</span>
                    <span class="child-go">›</span>
                  </li>
                  <li v-else class="child-form">
                    <div class="form-grid">
                      <CrudFields
                        :key="`child-${c.id}`"
                        :fields="descriptor.children.fields"
                        :draft="childDraft"
                        :errors="childErrors"
                        :ref-options="refOptions"
                        id-prefix="child"
                      />
                    </div>
                    <div v-if="childSaveError" class="save-error">{{ childSaveError }}</div>
                    <div class="child-actions">
                      <UButton color="error" variant="ghost" size="xs" :disabled="childSaving" @click="removeChild">
                        Eliminar
                      </UButton>
                      <div class="spacer" />
                      <UButton color="neutral" variant="ghost" size="xs" :disabled="childSaving" @click="closeChild">
                        Cancelar
                      </UButton>
                      <UButton color="primary" size="xs" :loading="childSaving" @click="saveChild">
                        Guardar
                      </UButton>
                    </div>
                  </li>
                </template>
                <li v-if="isChildNew" class="child-form">
                  <div class="form-grid">
                    <CrudFields
                      key="child-new"
                      :fields="descriptor.children.fields"
                      :draft="childDraft"
                      :errors="childErrors"
                      :ref-options="refOptions"
                      id-prefix="child"
                    />
                  </div>
                  <div v-if="childSaveError" class="save-error">{{ childSaveError }}</div>
                  <div class="child-actions">
                    <div class="spacer" />
                    <UButton color="neutral" variant="ghost" size="xs" :disabled="childSaving" @click="closeChild">
                      Cancelar
                    </UButton>
                    <UButton color="primary" size="xs" :loading="childSaving" @click="saveChild">
                      Guardar
                    </UButton>
                  </div>
                </li>
              </ul>
            </template>
          </div>

          <div v-if="saveError" class="save-error">{{ saveError }}</div>
        </div>
      </template>
    </UDashboardPanel>
  </template>
</template>

<style scoped>
/* The panes are `UDashboardPanel`s now (#13), so they own their surface, scroll,
   and the resize handle between them — the old `.md-view`/`.page-head`/`.md-grid`
   chrome and per-pane box-shadows are gone. What remains is the list-row and
   detail-form styling, on the @repo/ui brand tokens (repointed onto `--ui-*` by
   #9's theming shim, same as the other reconciled screens). */

.spacer {
  flex: 1;
}

/* master list (flush in the panel body: `:ui.body = p-0`) ------------------- */
.master-empty {
  padding: 22px 14px;
  text-align: center;
  color: var(--faint);
  font-size: 13px;
  margin: 0;
}
.master-list {
  list-style: none;
  margin: 0;
  padding: 6px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.mrow {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 9px 11px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.mrow:hover {
  background: var(--panel-2);
}
.mrow[aria-selected="true"] {
  background: var(--accent-soft);
  box-shadow: inset 2px 0 0 var(--accent);
}
.mrow-text {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.mrow-main {
  font-weight: 650;
  font-size: 14px;
  display: flex;
  align-items: center;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.mrow-sub {
  font-size: 12px;
  color: var(--faint);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.mrow-go {
  color: var(--faint);
  font-size: 16px;
}
.swatch-dot {
  width: 10px;
  height: 10px;
  border-radius: 3px;
  display: inline-block;
  margin-right: 7px;
  flex: none;
}

/* detail ------------------------------------------------------------------- */
.detail-empty {
  max-width: 340px;
  margin: 40px auto;
  text-align: center;
  color: var(--faint);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
}
.detail-empty p {
  margin: 0;
  font-size: 14px;
  line-height: 1.5;
}
.detail-body {
  display: flex;
  flex-direction: column;
  gap: 20px;
}
.hint {
  font-size: 12px;
  color: var(--faint);
  margin: 0;
}
.save-error {
  font-size: 13px;
  color: var(--danger);
  background: var(--danger-soft);
  border-radius: 8px;
  padding: 9px 11px;
}

/* the field grid — fields flow into as many columns as the pane fits, so a wide
   detail pane isn't a column of half-empty rows */
.form-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 16px 18px;
  align-items: start;
}

/* master-detail children (inline, in the detail pane) ---------------------- */
.children {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.children-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--faint);
}
.child-list {
  list-style: none;
  margin: 0;
  padding: 4px;
  background: var(--panel-2);
  border-radius: 8px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.child-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 11px;
  border-radius: 6px;
  cursor: pointer;
  font-size: 13px;
}
.child-row:hover {
  background: var(--panel);
}
.child-name {
  font-weight: 650;
}
.child-meta {
  color: var(--faint);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  margin-left: auto;
}
.child-go {
  color: var(--faint);
  font-size: 16px;
}
.child-form {
  padding: 14px;
  background: var(--panel);
  border-radius: 8px;
  box-shadow: 0 4px 14px -10px color-mix(in srgb, var(--ink) 50%, transparent);
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.child-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}
</style>
