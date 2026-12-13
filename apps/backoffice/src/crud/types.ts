// The contract the generic CRUD screen renders against (ticket 06). One
// `CrudScreen.vue` drives all five `auto` config screens (categorías,
// modificadores, terminales, impresoras, estaciones) from a per-module
// descriptor, reading the existing `generated/*` composables. This IS the
// parameterized view-template `uaikit generate` would eventually emit for the
// backoffice — hand-written here so all five screens run today on the mock layer
// without a generator, and so the deferred "should the generator emit the
// layered shape?" call (FRONTEND-ARCHITECTURE.md §"Not yet specified")
// can be answered against a concrete artifact. Flat CRUD only — no domain
// layering, per ADR-0005.
import type { Ref } from "vue";
import type { ResultAsync } from "neverthrow";
import type { RepoError } from "../shared/errors";

/** A persisted row — the generated composables' item shape, structurally. */
export type CrudRow = Record<string, unknown> & { id: string };

/**
 * The subset of a `generated/*` composable the screen needs — every one of the
 * five returns exactly this ({ items, loading, error, list/create/update/remove }),
 * so each descriptor adapts its `useX()` in with a single cast.
 */
export interface CrudRepo {
  items: Ref<CrudRow[]>;
  loading: Ref<boolean>;
  error: Ref<string | null>;
  list: () => Promise<void>;
  create: (data: Record<string, unknown>) => ResultAsync<CrudRow, RepoError>;
  update: (id: string, data: Record<string, unknown>) => ResultAsync<CrudRow, RepoError>;
  remove: (id: string) => ResultAsync<boolean, RepoError>;
}

/** A named option for a `select` field or a `badge` column's tone map. */
export interface CrudOption {
  value: string;
  label: string;
  /** Pill tone for `badge` columns; ignored by `select` fields. */
  tone?: "info" | "success" | "muted" | "danger";
}

/** How a value renders in the list table. */
export interface CrudColumn {
  key: string;
  label: string;
  kind?: "text" | "number" | "money" | "boolean" | "color" | "badge" | "ref";
  align?: "right";
  /** `badge`: value → { label, tone }. `ref`: which related descriptor to resolve. */
  options?: readonly CrudOption[];
  /** `ref` columns: the descriptor key whose rows label this id. */
  ref?: string;
}

/** How a value is edited in the create/edit modal. `money` edits euros, stores cents. */
export interface CrudField {
  key: string;
  label: string;
  type: "text" | "number" | "money" | "select" | "ref" | "boolean" | "color";
  required?: boolean;
  /** Allow empty → stored as null (only meaningful for `text`). */
  nullable?: boolean;
  /** `select`: the fixed choices. */
  options?: readonly CrudOption[];
  /** `ref`: the descriptor key whose rows are the choices (value = id, label = its `refLabel`). */
  ref?: string;
  min?: number;
  placeholder?: string;
  hint?: string;
}

/**
 * A master-detail sub-collection edited *inside* the parent's edit modal — the
 * one place flat CRUD isn't enough (a modifier group owns its options). Shown in
 * edit mode only, since a child row needs the saved parent's id as its foreign
 * key. Child rows are created/edited/deleted with their own generic form, exactly
 * like the top-level screen, filtered to the parent by `foreignKey`.
 */
export interface CrudChildren {
  /** Section heading, e.g. "Opciones". */
  title: string;
  singular: string;
  plural: string;
  gender: "m" | "f";
  /** The child collection's composable, adapted to `CrudRepo`. */
  useRepo: () => CrudRepo;
  /** The child column that points back at the parent row's id. */
  foreignKey: string;
  columns: CrudColumn[];
  fields: CrudField[];
  /** A blank child draft — WITHOUT the foreign key (filled from the parent). */
  blank: () => Record<string, unknown>;
  sort?: (a: CrudRow, b: CrudRow) => number;
}

/** Everything the generic screen needs to render one config collection. */
export interface CrudDescriptor {
  /** Registry key, also used as a `ref` target from other descriptors. */
  key: string;
  /** Route path this descriptor is mounted at (e.g. "/categorias"). */
  path: string;
  /** Plural page title (matches the nav label). */
  title: string;
  /** Singular, lowercase — for the "+ Nuevo …" button and delete confirm. */
  singular: string;
  /** Plural, lowercase — for the count line and empty state (Spanish plurals
   *  aren't just "+s": estación→estaciones, terminal→terminales). */
  plural: string;
  /** Grammatical gender of `singular`, for "Nuevo/Nueva" and "el/la". */
  gender: "m" | "f";
  /** The generated composable, adapted to `CrudRepo` (one cast at the call site). */
  useRepo: () => CrudRepo;
  /** Which field labels a row when this descriptor is a `ref` target. */
  refLabel: string;
  columns: CrudColumn[];
  fields: CrudField[];
  /** A blank draft for the create modal. */
  blank: () => Record<string, unknown>;
  /** Optional client-side ordering for the list. */
  sort?: (a: CrudRow, b: CrudRow) => number;
  /** Optional master-detail sub-collection edited in the row's modal (edit mode only). */
  children?: CrudChildren;
  /** A `view` collection (ticket 06): rows are derived from SQL, never written, so
   *  the screen hides create/edit/delete and renders the form read-only. */
  readOnly?: boolean;
}
