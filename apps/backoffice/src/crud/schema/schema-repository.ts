// The schema repository contract (ticket 01) — the write/read seam for the
// schema-as-data model, every fallible op a neverthrow `ResultAsync` (the
// standing backoffice convention). Deliberately shaped like PocketBase's
// `/api/collections` surface (list/create/update/delete a collection; add/edit/
// remove a field) so the mock impl (infrastructure/mock/schema-store.ts) can be
// swapped for a real `PbSchemaRepository` in one line at di/container.ts.
//
// Reads for RENDERING don't go through here — `CrudScreen` derives its descriptor
// synchronously from the reactive `schemaState` store, so edits re-render. This
// contract is the async WRITE surface the editor (ticket 02) drives.
import type { ResultAsync } from "neverthrow";
import type { RepoError } from "../../shared/errors";
import type {
  CollectionType,
  FieldType,
  FieldOption,
  SchemaCollection,
  SchemaField,
} from "./model";

/** A net-new collection's identity, at creation (fields added afterwards). */
export interface NewCollectionInput {
  key: string;
  title: string;
  singular: string;
  icon?: string;
  type?: CollectionType;
  query?: string;
}

/** A field to add to a collection — everything but its generated `id`. */
export type NewFieldInput = Omit<SchemaField, "id" | "system"> & {
  /** New fields are always non-system (custom); system fields are seeded only. */
  system?: false;
};

/** The editable slice of a field (system fields accept only list/form/default). */
export interface FieldPatch {
  /** Rename a custom field's stored column (slugified, unique). System fields
   *  reject it — their key is locked identity. */
  key?: string;
  label?: string;
  type?: FieldType;
  required?: boolean;
  inList?: boolean;
  inForm?: boolean;
  listOrder?: number;
  defaultValue?: unknown;
  options?: FieldOption[];
  ref?: string | null;
  maxSelect?: number;
  hint?: string;
  placeholder?: string;
  nullable?: boolean;
  min?: number | null;
}

/** The editable slice of a collection's own identity. */
export interface CollectionPatch {
  title?: string;
  icon?: string;
  singular?: string;
  /** `view` collections (ticket 06): re-deriving fields from a new SELECT. */
  query?: string;
}

export interface SchemaRepository {
  /** Every collection, shipped + net-new, in registry order. */
  listCollections(): ResultAsync<SchemaCollection[], RepoError>;
  /** One collection by key, or `NotFoundError`. */
  getCollection(key: string): ResultAsync<SchemaCollection, RepoError>;
  /** Create a net-new (non-system) collection. */
  createCollection(input: NewCollectionInput): ResultAsync<SchemaCollection, RepoError>;
  /** Patch a collection's identity; system collections reject a key change. */
  updateCollection(key: string, patch: CollectionPatch): ResultAsync<SchemaCollection, RepoError>;
  /** Delete a net-new collection; system collections are undeletable. */
  deleteCollection(key: string): ResultAsync<boolean, RepoError>;

  /** Add a custom field to a collection. */
  createField(collectionKey: string, field: NewFieldInput): ResultAsync<SchemaField, RepoError>;
  /** Patch a field; system fields accept only list/form/default changes. */
  updateField(
    collectionKey: string,
    fieldId: string,
    patch: FieldPatch,
  ): ResultAsync<SchemaField, RepoError>;
  /** Remove a custom field; system fields are undeletable. */
  deleteField(collectionKey: string, fieldId: string): ResultAsync<boolean, RepoError>;
}
