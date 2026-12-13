// The descriptor-derivation adapter (ticket 01) — the pure function that turns a
// schema-store collection into the `CrudDescriptor` `CrudScreen` already renders.
// This is what makes `CrudDescriptor` "data": columns, form fields, labels and
// defaults come from the reactive `schemaState` (edit a field → the screen
// re-renders), while the code-only wiring a schema can't hold — the row
// composable (`useRepo`), list ordering (`sort`), the ref label, plurals/gender
// and any master-detail `children` — comes from a per-collection BINDING.
//
// For the shipped collections the binding comes from crud/bindings.ts (ticket 07)
// — the code-only slice a `SchemaField` row can't hold, now the ONLY thing the old
// descriptors.ts kept. A net-new collection has no binding, so it gets a synthetic
// one backed by a generic mock store; `BINDINGS` remains the ledger of what fog
// must graduate before a binding can retire entirely.
import { computed, ref, type Ref } from "vue";
import { errAsync } from "neverthrow";
import { mockClient } from "../../infrastructure/mock/mock-client";
import { schemaState } from "../../infrastructure/mock/schema-store";
import { ValidationError } from "../../shared/errors";
import { BINDINGS, BINDING_KEY_BY_PATH, type CollectionBinding } from "../bindings";
import type {
  CrudColumn,
  CrudDescriptor,
  CrudField,
  CrudRepo,
  CrudRow,
} from "../types";
import type { FieldType, SchemaCollection, SchemaField } from "./model";
import { deriveViewFields, sampleViewRows } from "./view";

/** A generic mock-backed repo for a net-new collection's rows (tickets 02/03). */
function useGenericRepo(collectionKey: string): CrudRepo {
  const store = mockClient.ensure<CrudRow & { created: string; updated: string; collectionId: string; collectionName: string }>(collectionKey);
  return {
    items: store.items as unknown as Ref<CrudRow[]>,
    loading: ref(false),
    error: ref<string | null>(null),
    // `items` is the store's own reactive ref, so a refresh is a no-op.
    list: async () => {},
    create: (data) => store.create(data as never),
    update: (id, data) => store.update(id, data as never),
    remove: (id) => store.remove(id),
  };
}

/** A read-only repo for a view collection (ticket 06): rows are DERIVED from the
 *  collection's SQL, never stored, so writes are rejected. `items` is a computed
 *  over `col.query`, so editing the SELECT re-fabricates the rows reactively. */
function useViewRepo(col: SchemaCollection): CrudRepo {
  const items = computed(() => sampleViewRows(deriveViewFields(col.query ?? "")));
  const denied = () => errAsync(new ValidationError("Una vista es de solo lectura."));
  return {
    items: items as unknown as Ref<CrudRow[]>,
    loading: ref(false),
    error: ref<string | null>(null),
    list: async () => {},
    create: denied,
    update: denied,
    remove: denied,
  };
}

/** The binding for a collection: the shipped one from BINDINGS, or a synthetic. */
function bindingFor(col: SchemaCollection): CollectionBinding {
  const binding = BINDINGS[col.key];
  if (binding) return binding;
  // Net-new (or bespoke) collection: default the presentation, back rows with a
  // generic store, and label rows by the first text field (or key).
  const label = col.fields.find((f) => f.type === "text" && f.inList)?.key
    ?? col.fields.find((f) => f.type === "text")?.key
    ?? "id";
  return {
    path: `/coleccion/${col.key}`,
    plural: col.title.toLocaleLowerCase("es"),
    gender: "f",
    refLabel: label,
    useRepo: () => useGenericRepo(col.key),
  };
}

/** field type → list column kind. `text`/`textarea` render as a plain cell
 *  (no `kind`), matching the hand-authored descriptors. */
function columnKind(type: FieldType): CrudColumn["kind"] | undefined {
  switch (type) {
    case "number":
      return "number";
    case "money":
      return "money";
    case "boolean":
      return "boolean";
    case "color":
      return "color";
    case "ref":
      return "ref";
    case "select":
      return "badge";
    default:
      return undefined; // text / textarea
  }
}

function toColumn(f: SchemaField): CrudColumn {
  const kind = columnKind(f.type);
  return {
    key: f.key,
    // A just-added custom field has no visible label yet; fall back to its key so
    // the derived list header is never blank (the editor keeps label optional).
    label: f.label || f.key,
    ...(kind ? { kind } : {}),
    ...(kind === "number" || kind === "money" ? { align: "right" as const } : {}),
    ...(f.options.length ? { options: f.options } : {}),
    ...(f.ref ? { ref: f.ref } : {}),
  };
}

function toField(f: SchemaField): CrudField {
  // `textarea` has no distinct CrudField type — CrudScreen renders it as text.
  const type = (f.type === "textarea" ? "text" : f.type) as CrudField["type"];
  return {
    key: f.key,
    label: f.label || f.key,
    type,
    ...(f.required ? { required: true } : {}),
    ...(f.nullable ? { nullable: true } : {}),
    ...(f.options.length ? { options: f.options } : {}),
    ...(f.ref ? { ref: f.ref } : {}),
    ...(f.min != null ? { min: f.min } : {}),
    ...(f.placeholder ? { placeholder: f.placeholder } : {}),
    ...(f.hint ? { hint: f.hint } : {}),
  };
}

/** A view collection's descriptor (ticket 06): columns + form come from the
 *  SQL-derived fields (not `col.fields`, which a view leaves empty), its rows from
 *  the read-only view repo, and the whole screen is `readOnly`. */
function deriveViewDescriptor(col: SchemaCollection): CrudDescriptor {
  const viewFields = deriveViewFields(col.query ?? "");
  const refLabel = viewFields.find((f) => f.type === "text" && f.key !== "id")?.key
    ?? viewFields[0]?.key
    ?? "id";
  return {
    key: col.key,
    path: `/coleccion/${col.key}`,
    title: col.title,
    singular: col.singular,
    plural: col.title.toLocaleLowerCase("es"),
    gender: "f",
    useRepo: () => useViewRepo(col),
    refLabel,
    columns: viewFields.map(toColumn),
    fields: viewFields.map(toField),
    blank: () => ({}),
    readOnly: true,
  };
}

/** Turn one schema collection into the descriptor `CrudScreen` renders. */
export function deriveDescriptor(col: SchemaCollection): CrudDescriptor {
  if (col.type === "view") return deriveViewDescriptor(col);
  const binding = bindingFor(col);
  const columns = col.fields
    .filter((f) => f.inList)
    .sort((a, b) => (a.listOrder ?? Number.MAX_SAFE_INTEGER) - (b.listOrder ?? Number.MAX_SAFE_INTEGER))
    .map(toColumn);
  const fields = col.fields.filter((f) => f.inForm).map(toField);
  const defaults = Object.fromEntries(col.fields.map((f) => [f.key, f.defaultValue]));
  return {
    key: col.key,
    path: binding.path,
    title: col.title,
    singular: col.singular,
    plural: binding.plural,
    gender: binding.gender,
    useRepo: binding.useRepo,
    refLabel: binding.refLabel,
    columns,
    fields,
    blank: () => ({ ...defaults }),
    ...(binding.sort ? { sort: binding.sort } : {}),
    ...(binding.children ? { children: binding.children } : {}),
  };
}

// ---- lookups (the reactive descriptor resolvers) ---------------------------

/** The descriptor for a route path, derived live from the schema store. Returns
 *  `undefined` for a path no collection owns (placeholder routes). */
export function deriveDescriptorByPath(path: string): CrudDescriptor | undefined {
  // Shipped paths resolve via the binding's path; net-new via `/coleccion/<key>`.
  const key = BINDING_KEY_BY_PATH[path]
    ?? schemaState.collections.find((c) => `/coleccion/${c.key}` === path)?.key;
  if (!key) return undefined;
  const col = schemaState.collections.find((c) => c.key === key);
  return col ? deriveDescriptor(col) : undefined;
}

/** The descriptor for a collection key, derived live — used to resolve `ref`
 *  targets (labels + option lists) from within CrudScreen. */
export function deriveDescriptorByKey(key: string): CrudDescriptor | undefined {
  const col = schemaState.collections.find((c) => c.key === key);
  return col ? deriveDescriptor(col) : undefined;
}
