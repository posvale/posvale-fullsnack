<script setup lang="ts">
// «Colecciones» — the real schema editor (ticket 02), a full-height MASTER/DETAIL
// screen: the collections list on the left, the PocketBase-style editor pane on
// the right. The port of the approved prototype (src/prototype/schema-editor)
// onto the real schema-as-data seam (ticket 01): it lists the reactive
// `schemaState`, and structural writes — create / delete a collection — go through
// the `SchemaRepository` (di/container.ts). Field-level edits are handled inside
// CollectionDetail. A net-new collection is an uncommitted local `draft` until its
// "Crear" commits it through the repo.
import { ref, computed } from "vue";
import { schemaRepository as repo } from "../../../di/container";
import { schemaState, resetSchema } from "../../../infrastructure/mock/schema-store";
import { typeMeta, type SchemaCollection } from "../model";
import CollectionDetail from "./CollectionDetail.vue";
import ScreenPanel from "../../../shell/ScreenPanel.vue";

// The uncommitted net-new collection (null unless "+ Nueva colección" is active).
const draft = ref<SchemaCollection | null>(null);
const selected = ref<SchemaCollection | null>(schemaState.collections[0] ?? null);

const isNew = computed(() => selected.value !== null && selected.value === draft.value);
const items = computed<SchemaCollection[]>(() =>
  draft.value ? [...schemaState.collections, draft.value] : schemaState.collections,
);
const isSelected = (c: SchemaCollection): boolean => c === selected.value;

function select(c: SchemaCollection): void {
  if (c === selected.value) return;
  draft.value = null; // discard an unnamed net-new when navigating away
  selected.value = c;
}

function create(): void {
  const c: SchemaCollection = {
    key: "__draft__",
    title: "",
    icon: "▦",
    singular: "registro",
    type: "base",
    system: false,
    fields: [],
    hooks: [],
  };
  draft.value = c;
  selected.value = c;
}

/** CollectionDetail committed the draft: select the now-persisted collection. */
function onCreated(key: string): void {
  draft.value = null;
  selected.value = schemaState.collections.find((c) => c.key === key) ?? schemaState.collections[0] ?? null;
}

const error = ref<string | null>(null);
function del(): void {
  const cur = selected.value;
  if (!cur) return;
  if (isNew.value) {
    draft.value = null;
    selected.value = schemaState.collections[0] ?? null;
    return;
  }
  repo.deleteCollection(cur.key).match(() => {
    selected.value = schemaState.collections[0] ?? null;
  }, (e) => (error.value = e.message));
}

function reset(): void {
  resetSchema();
  draft.value = null;
  selected.value = schemaState.collections[0] ?? null;
}
</script>

<template>
  <ScreenPanel>
    <!-- Screen name → navbar title (was the head <h1>, #5/#8). -->
    <template #title>
      <span class="pnl-name">Colecciones</span>
      <span class="pnl-sub">Define las entidades del backoffice — campos, listas y formularios</span>
    </template>

    <!-- Actions → navbar right. -->
    <template #actions>
      <UButton
        icon="i-lucide-rotate-ccw"
        color="neutral"
        variant="ghost"
        title="Restablecer al esquema de fábrica"
        @click="reset"
      >
        Restablecer
      </UButton>
      <UButton icon="i-lucide-plus" color="primary" @click="create">
        Nueva colección
      </UButton>
    </template>

    <section class="body">
    <div v-if="error" class="err"><i class="ri-error-warning-line" /> {{ error }}</div>

    <div class="md">
      <!-- master: collections -->
      <aside class="master">
        <ul class="clist">
          <li v-for="c in items" :key="c.key">
            <button class="crow" :aria-selected="isSelected(c)" @click="select(c)">
              <span class="cic">{{ c.icon }}</span>
              <span class="ctext">
                <span class="cname">
                  {{ c.title || "(sin nombre)" }}
                  <i v-if="c.system" class="clock ri-lock-2-line" title="Colección del sistema" />
                </span>
                <span class="cmeta">
                  <template v-if="c.type === 'view'">
                    <i class="ri-table-line" /> Vista · SQL
                  </template>
                  <template v-else>
                    {{ c.fields.length }} campos
                    <span class="ficons">
                      <i v-for="f in c.fields.slice(0, 5)" :key="f.id" :class="typeMeta(f.type).ri" />
                      <span v-if="c.fields.length > 5">…</span>
                    </span>
                  </template>
                </span>
              </span>
              <i class="cgo ri-arrow-right-s-line" />
            </button>
          </li>
        </ul>
      </aside>

      <!-- detail: the PocketBase-style editor -->
      <section class="detail">
        <CollectionDetail
          v-if="selected"
          :key="isNew ? '__draft__' : selected.key"
          :col="selected"
          :is-new="isNew"
          @delete="del"
          @created="onCreated"
        />
        <div v-else class="empty">
          <p>Selecciona una colección de la izquierda para editar sus campos, o crea una nueva.</p>
          <UButton icon="i-lucide-plus" color="primary" @click="create">
            Nueva colección
          </UButton>
        </div>
      </section>
    </div>
    </section>
  </ScreenPanel>
</template>

<style scoped>
/* The body fills the panel; the two-pane grid owns the remaining height. The
   title + actions now live in the ScreenPanel navbar (#5/#8). */
.body { height: 100%; display: flex; flex-direction: column; min-height: 0; }
.pnl-name { font-weight: 800; letter-spacing: -0.02em; margin-right: 8px; }
.pnl-sub { font-size: 13px; font-weight: 500; color: var(--muted); }

.err { display: flex; align-items: center; gap: 8px; padding: 10px 12px; margin-bottom: 12px; border-radius: 9px; background: var(--danger-soft); color: var(--danger); font-size: 13px; font-weight: 600; flex: none; }

/* full-height two-pane */
.md { flex: 1; min-height: 0; display: grid; grid-template-columns: 300px 1fr; gap: 16px; align-items: stretch; }
.master, .detail {
  min-height: 0; background: var(--panel); border-radius: var(--radius);
  box-shadow: 0 1px 2px color-mix(in srgb, var(--ink) 6%, transparent),
    0 10px 26px -20px color-mix(in srgb, var(--ink) 55%, transparent);
  display: flex; flex-direction: column; overflow: hidden;
}

/* master */
.clist { list-style: none; margin: 0; padding: 8px; overflow-y: auto; display: flex; flex-direction: column; gap: 3px; }
.crow {
  width: 100%; display: flex; align-items: center; gap: 12px; padding: 11px 12px; cursor: pointer;
  background: transparent; border: none; border-radius: 9px; color: inherit; font: inherit; text-align: left;
}
.crow:hover { background: var(--panel-2); }
.crow[aria-selected="true"] { background: var(--accent-soft); box-shadow: inset 2px 0 0 var(--accent); }
.cic { font-size: 20px; width: 26px; text-align: center; flex: none; }
.ctext { display: flex; flex-direction: column; gap: 2px; min-width: 0; flex: 1; }
.cname { font-weight: 700; font-size: 14px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.clock { font-size: 11px; color: var(--faint); margin-left: 4px; vertical-align: baseline; }
.cmeta { font-size: 12px; color: var(--faint); display: flex; align-items: center; gap: 6px; }
.ficons { display: inline-flex; align-items: center; gap: 4px; }
.ficons i { font-size: 13px; }
.cgo { color: var(--faint); font-size: 18px; }
.crow[aria-selected="true"] .cgo { color: var(--accent); }

/* detail */
.empty { margin: auto; max-width: 320px; text-align: center; color: var(--faint); display: flex; flex-direction: column; align-items: center; gap: 16px; padding: 40px 24px; }
.empty p { margin: 0; font-size: 14px; line-height: 1.5; }

@media (max-width: 820px) {
  .md { grid-template-columns: 1fr; }
  .master { max-height: 240px; }
}
</style>
