// The schema-as-data model (ticket 01) — the real, editable source of truth the
// backoffice's generic CRUD screens now render from. `CrudDescriptor` stops being
// hand-authored TS and becomes DATA (ticket 07: the presentation is authored as
// this schema; only the code-only slice remains, in crud/bindings.ts): a
// collection carries its fields, each field its type + list/form/default config,
// and a runtime
// adapter (crud/schema/derive.ts) turns a collection into the `CrudDescriptor`
// `CrudScreen` already consumes. Editing a field = editing a row here.
//
// This is the real seam the schema editor writes through. It is deliberately
// shaped to mirror PocketBase's `/api/collections` payload, so swapping the mock
// repository for a real PB adapter stays a one-line change at di/container.ts.

/** The v1 field palette — exactly the eight kinds `CrudScreen` renders. PB's
 *  date/email/url/file/json and master-detail `children` stay deferred. */
export type FieldType =
  | "text"
  | "textarea"
  | "number"
  | "money"
  | "select"
  | "boolean"
  | "color"
  | "ref";

export interface FieldTypeMeta {
  type: FieldType;
  label: string;
  glyph: string;
  /** Remix Icon class — mirrors PocketBase's icon-forward field rows. */
  ri: string;
}

/** The palette metadata, for the editor's type picker (ticket 02). */
export const FIELD_TYPES: FieldTypeMeta[] = [
  { type: "text", label: "Texto", glyph: "T", ri: "ri-text" },
  { type: "textarea", label: "Texto largo", glyph: "¶", ri: "ri-edit-2-line" },
  { type: "number", label: "Número", glyph: "#", ri: "ri-hashtag" },
  { type: "money", label: "Moneda", glyph: "€", ri: "ri-money-euro-circle-line" },
  { type: "select", label: "Selección", glyph: "▾", ri: "ri-list-check" },
  { type: "boolean", label: "Sí / No", glyph: "◑", ri: "ri-toggle-line" },
  { type: "color", label: "Color", glyph: "●", ri: "ri-palette-line" },
  { type: "ref", label: "Referencia", glyph: "→", ri: "ri-mind-map" },
];

export function typeMeta(t: FieldType): FieldTypeMeta {
  return FIELD_TYPES.find((m) => m.type === t) ?? FIELD_TYPES[0]!;
}

/** A `select` field's choice. `tone` colours the derived list badge (PB has no
 *  tone; it's ours, carried so the config screens keep their pill colours). */
export interface FieldOption {
  value: string;
  label: string;
  tone?: "info" | "success" | "muted" | "danger";
}

/**
 * A single field of a collection — one editable "row" of the schema. The
 * derivation adapter maps these onto `CrudColumn` (when `inList`) and `CrudField`
 * (when `inForm`); the presentation extras (hint/placeholder/nullable/min) ride
 * along so a derived descriptor renders identically to the hand-authored one.
 */
export interface SchemaField {
  /** Stable identity for editing/reordering — not the persisted key. */
  id: string;
  /** The stored column name (PB slug: lowercase, underscores). */
  key: string;
  label: string;
  type: FieldType;
  required: boolean;
  /** Show as a column on the list screen. */
  inList: boolean;
  /** Show in the create/edit form. */
  inForm: boolean;
  /** Column order when `inList` (lower first); absent → appended after ordered. */
  listOrder?: number;
  /** The value seeded into a new record's draft. */
  defaultValue: unknown;
  /** `select`: the choices. */
  options: FieldOption[];
  /** `ref`: the target collection key. */
  ref: string | null;
  /** `select`/`ref`: 1 = single, >1 = multiple (PB's maxSelect). */
  maxSelect: number;
  /** A shipped field the TPV depends on: identity (name/type) locked, but its
   *  `inList`/`inForm`/`defaultValue` stay editable. Custom fields are `false`. */
  system: boolean;
  // ---- presentation carried through to the derived descriptor ---------------
  /** Help text under the form input. */
  hint?: string;
  placeholder?: string;
  /** `text`/`number`: empty → stored as null. */
  nullable?: boolean;
  /** `number`: minimum value. */
  min?: number | null;
}

/** PocketBase collection kinds we model. `view` = read-only, fields derived from
 *  a SQL SELECT (ticket 06). Auth collections are out of scope. */
export type CollectionType = "base" | "view";

/**
 * A collection — a table's worth of schema. Shipped collections are `system`
 * (locked identity, additive custom fields); net-new ones are fully editable.
 */
export interface SchemaCollection {
  /** Registry key, and the `ref` target other collections point at. */
  key: string;
  title: string;
  icon: string;
  singular: string;
  type: CollectionType;
  /** A collection we ship with the POS: name fixed, not deletable, shipped fields
   *  locked. Net-new collections are `false`. */
  system: boolean;
  /** `view` collections only (ticket 06): the SQL SELECT that derives its rows. */
  query?: string;
  fields: SchemaField[];
  /** Per-entity hooks — not yet designed (map fog); the count feeds the Hooks tab
   *  badge in the editor. Always empty for now. */
  hooks: { enabled: boolean }[];
}

/** PB slugifies field/collection names on input (lowercase, underscores). */
export function slugify(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^\w]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

let seq = 0;
/** A fresh field id. Stable within a session; ids are not persisted keys. */
export function fieldId(): string {
  return `f${++seq}`;
}
