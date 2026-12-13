// The mock schema store (ticket 01) — the in-memory, reactive source of truth for
// the schema-as-data model, and the `MockSchemaRepository` that writes it. This is
// the schema-layer analog of mock-client.ts: where mock-client holds ROW data per
// collection, this holds the SCHEMA (the collections + their fields). `CrudScreen`
// derives its descriptor from `schemaState` (crud/schema/derive.ts), so a field
// edited here re-renders the target collection's real list+form.
//
// Seeded once at module load with HAND-AUTHORED schema data (ticket 07): every
// shipped collection — the five config ones here, plus the products/floor domain
// models — is authored directly as `SchemaCollection` / `SchemaField`, so the
// schema store is the ONE source of presentation the screens render from. (Before
// ticket 07 the five config collections were projected out of crud/descriptors.ts
// at boot, which left half of each descriptor a seed-only lie; that is gone —
// descriptors.ts shrank to the code-only crud/bindings.ts registry.) Shipped
// collections + their shipped fields are `system: true` (locked identity, editable
// list/form/default); net-new collections are fully editable.
//
// Swapping to a real backend replaces `MockSchemaRepository` with a
// `PbSchemaRepository` (over `/api/collections`) at di/container.ts — nothing else
// moves. Building that PB adapter is out of scope (map: Out of scope).
import { reactive } from "vue";
import { ResultAsync, okAsync, errAsync } from "neverthrow";
import {
  RepoError,
  NotFoundError,
  ValidationError,
} from "../../shared/errors";
import type {
  FieldOption,
  FieldType,
  SchemaCollection,
  SchemaField,
} from "../../crud/schema/model";
import { fieldId, slugify } from "../../crud/schema/model";
import type {
  CollectionPatch,
  FieldPatch,
  NewCollectionInput,
  NewFieldInput,
  SchemaRepository,
} from "../../crud/schema/schema-repository";
import {
  ALLERGENS,
  PRODUCT_COURSES,
  TAX_RATES,
  blankProductFields,
} from "../../modules/products/domain/model/product";
import { TABLE_SHAPES, TABLE_STATES } from "../../modules/floor/domain/model/floor";

// ---- shipped config collections (the five `auto` screens) ------------------
// Hand-authored as schema DATA (ticket 07): each field is a `SchemaField` row, the
// honest form of what the store holds — replacing the old boot-time projection of
// crud/descriptors.ts. `sf()` (below) defaults a field to `system: true`, `inList`
// + `inForm`, single-select; per field we set `listOrder` (its column position),
// `defaultValue` (the old `blank()` value), and any options/ref/min/hint. The code
// -only slice (useRepo/sort/plural/gender/children) lives in crud/bindings.ts.

/** categorías — the product grid's colour-coded families. */
function categoriesCollection(): SchemaCollection {
  return {
    key: "categories",
    title: "Categorías",
    icon: "🏷️",
    singular: "categoría",
    type: "base",
    system: true,
    hooks: [],
    fields: [
      sf("name", "Nombre", "text", { required: true, listOrder: 1, defaultValue: "" }),
      sf("color", "Color", "color", { listOrder: 0, defaultValue: "#3C79A0" }),
      sf("sort", "Orden en la parrilla", "number", { required: true, listOrder: 2, defaultValue: 0, min: 0 }),
    ],
  };
}

/** estaciones — kitchen/bar prep stations a comanda routes to. */
function stationsCollection(): SchemaCollection {
  return {
    key: "stations",
    title: "Estaciones",
    icon: "🔥",
    singular: "estación",
    type: "base",
    system: true,
    hooks: [],
    fields: [
      sf("name", "Nombre", "text", { required: true, listOrder: 0, defaultValue: "" }),
      sf("printer_id", "Impresora", "ref", { required: true, ref: "printers", listOrder: 1, defaultValue: "" }),
      sf("copies", "Copias de comanda", "number", { required: true, min: 1, listOrder: 2, defaultValue: 1 }),
    ],
  };
}

/** modificadores — the reusable option groups a product attaches (options edited
 *  inside the group modal via the binding's `children`, not as fields here). */
function modifierGroupsCollection(): SchemaCollection {
  return {
    key: "modifierGroups",
    title: "Modificadores",
    icon: "⚙️",
    singular: "grupo",
    type: "base",
    system: true,
    hooks: [],
    fields: [
      sf("name", "Nombre del grupo", "text", { required: true, listOrder: 0, defaultValue: "" }),
      sf("required", "Selección obligatoria", "boolean", { listOrder: 1, defaultValue: false }),
      sf("min_select", "Mínimo a elegir", "number", { required: true, min: 0, listOrder: 2, defaultValue: 0 }),
      sf("max_select", "Máximo a elegir", "number", { required: true, min: 1, listOrder: 3, defaultValue: 1 }),
    ],
  };
}

/** terminales — the till/handheld devices that issue tickets. */
function terminalsCollection(): SchemaCollection {
  return {
    key: "terminals",
    title: "Terminales",
    icon: "🖥️",
    singular: "terminal",
    type: "base",
    system: true,
    hooks: [],
    fields: [
      sf("name", "Nombre", "text", { required: true, listOrder: 0, defaultValue: "" }),
      sf("kind", "Tipo", "select", {
        required: true,
        listOrder: 1,
        defaultValue: "till",
        options: [
          { value: "till", label: "Fija" },
          { value: "handheld", label: "Comandero" },
        ],
      }),
      sf("series_prefix", "Prefijo de serie", "text", {
        required: true,
        listOrder: 2,
        defaultValue: "",
        hint: "Ej. «A» → tiques A-0001.",
      }),
      sf("next_number", "Próximo número", "number", { required: true, min: 1, listOrder: 3, defaultValue: 1 }),
      sf("printer_id", "Impresora de tique", "ref", { required: true, ref: "printers", listOrder: 4, defaultValue: "" }),
    ],
  };
}

/** impresoras — the network/USB printers a station or terminal drives. */
function printersCollection(): SchemaCollection {
  return {
    key: "printers",
    title: "Impresoras",
    icon: "🖨️",
    singular: "impresora",
    type: "base",
    system: true,
    hooks: [],
    fields: [
      sf("name", "Nombre", "text", { required: true, listOrder: 0, defaultValue: "" }),
      sf("role", "Función", "select", {
        required: true,
        listOrder: 1,
        defaultValue: "kitchen",
        options: [
          { value: "ticket", label: "Tique", tone: "info" },
          { value: "kitchen", label: "Cocina", tone: "success" },
          { value: "bar", label: "Barra", tone: "muted" },
        ],
      }),
      sf("transport", "Conexión", "select", {
        required: true,
        listOrder: 2,
        defaultValue: "network",
        options: [
          { value: "network", label: "Red" },
          { value: "usb", label: "USB" },
        ],
      }),
      sf("address", "Dirección IP", "text", {
        listOrder: 3,
        defaultValue: "",
        nullable: true,
        placeholder: "192.168.1.50 · vacío si USB",
        hint: "Sólo para conexión de red.",
      }),
    ],
  };
}

/** The five `auto` config collections, in the pre-07 `DESCRIPTORS` order so the
 *  «Colecciones» list is unchanged (not NAV order — the two differ). */
function configCollections(): SchemaCollection[] {
  return [
    categoriesCollection(),
    stationsCollection(),
    modifierGroupsCollection(),
    terminalsCollection(),
    printersCollection(),
  ];
}

// ---- bespoke system collections (products + floor) -------------------------
// Products and the floor (Sala) are hand-modelled bespoke features, not in
// DESCRIPTORS, so their schema is transcribed from their domain models
// (product.ts / floor.ts). Same rule as the config ones: shipped fields locked,
// custom fields additive. They are seeded so the editor (ticket 02) lists every
// shipped entity; their rows render through the bespoke product sheet / floor
// designer, not CrudScreen.
const opts = (arr: readonly (string | number)[], labels?: Record<string, string>): FieldOption[] =>
  arr.map((v) => ({ value: String(v), label: labels?.[String(v)] ?? String(v) }));

function sf(key: string, label: string, type: FieldType, extra: Partial<SchemaField> = {}): SchemaField {
  return {
    id: fieldId(),
    key,
    label,
    type,
    required: false,
    inList: true,
    inForm: true,
    defaultValue: null,
    options: [],
    ref: null,
    maxSelect: 1,
    system: true,
    min: null,
    ...extra,
  };
}

function withDefaults(fields: SchemaField[], blank: Record<string, unknown>): SchemaField[] {
  for (const f of fields) if (f.key in blank) f.defaultValue = blank[f.key];
  return fields;
}

function productsCollection(): SchemaCollection {
  return {
    key: "products",
    title: "Productos",
    icon: "🍽️",
    singular: "producto",
    type: "base",
    system: true,
    hooks: [],
    fields: withDefaults(
      [
        sf("sku", "SKU", "text", { inList: false, hint: "Referencia interna (opcional)." }),
        sf("name", "Nombre", "text", { required: true }),
        sf("price_cents", "PVP", "money", { required: true }),
        sf("tax_rate", "IVA", "select", {
          required: true,
          inList: false,
          options: opts(TAX_RATES, Object.fromEntries(TAX_RATES.map((r) => [r, `${r} %`]))),
        }),
        sf("category_id", "Categoría", "ref", { required: true, ref: "categories" }),
        sf("station_id", "Estación", "ref", { inList: false, ref: "stations" }),
        sf("course", "Pase", "select", {
          inList: false,
          options: opts(PRODUCT_COURSES, { first: "Primero", second: "Segundo", dessert: "Postre" }),
        }),
        sf("allergens", "Alérgenos", "select", {
          inList: false,
          maxSelect: ALLERGENS.length,
          options: opts(ALLERGENS),
        }),
        sf("prep_minutes", "Minutos de preparación", "number", { inList: false }),
        sf("half_portion_pct", "Media ración (% del PVP)", "number", { inList: false }),
        sf("button_color", "Color del botón", "color", { inList: false }),
        sf("visible_in_pos", "Visible en el TPV", "boolean"),
        sf("eighty_sixed_until", "86 hasta", "text", {
          inList: false,
          hint: "Agotado hoy — se restablece al cierre.",
        }),
        sf("active", "Activo", "boolean", { inList: false }),
      ],
      blankProductFields() as unknown as Record<string, unknown>,
    ),
  };
}

/** tarifas — named context price lists (Terraza, Happy hour). A bespoke screen
 *  (the per-product price matrix) renders these, not CrudScreen — listed here so
 *  «Colecciones» shows every shipped entity, like products/floor. Its per-product
 *  overrides (`tariff_prices`) are a bespoke sub-editor, not a schema collection,
 *  exactly as a modifier group's options aren't. */
function tariffsCollection(): SchemaCollection {
  return {
    key: "pos_tariffs",
    title: "Tarifas",
    icon: "💶",
    singular: "tarifa",
    type: "base",
    system: true,
    hooks: [],
    fields: [
      sf("name", "Nombre", "text", { required: true }),
      sf("note", "Nota", "text", { inList: false, nullable: true, hint: "Contexto de la tarifa (opcional)." }),
    ],
  };
}

function zonesCollection(): SchemaCollection {
  return {
    key: "pos_zones",
    title: "Zonas",
    icon: "🗺️",
    singular: "zona",
    type: "base",
    system: true,
    hooks: [],
    fields: [
      sf("name", "Nombre", "text", { required: true }),
      sf("sort", "Orden", "number", { required: true }),
      sf("background_image", "Imagen de fondo", "text", {
        inList: false,
        hint: "URL o imagen del plano de la zona.",
      }),
      sf("tariff_id", "Tarifa", "ref", { inList: false, ref: "pos_tariffs", nullable: true }),
    ],
  };
}

function tablesCollection(): SchemaCollection {
  return {
    key: "pos_tables",
    title: "Mesas",
    icon: "🪑",
    singular: "mesa",
    type: "base",
    system: true,
    hooks: [],
    fields: [
      sf("zone_id", "Zona", "ref", { required: true, ref: "pos_zones" }),
      sf("code", "Código", "text", { required: true }),
      sf("seats", "Plazas", "number", { required: true }),
      sf("shape", "Forma", "select", {
        inList: false,
        options: opts(TABLE_SHAPES, { square: "Cuadrada", rect: "Rectangular", circle: "Redonda" }),
      }),
      sf("x", "X", "number", { inList: false }),
      sf("y", "Y", "number", { inList: false }),
      sf("w", "Ancho", "number", { inList: false }),
      sf("h", "Alto", "number", { inList: false }),
      sf("rotation", "Rotación", "number", { inList: false }),
      sf("mergeable", "Combinable", "boolean", { inList: false }),
      sf("default_printer_id", "Impresora por defecto", "ref", { inList: false, ref: "printers" }),
      sf("tariff_id", "Tarifa", "ref", { inList: false, ref: "pos_tariffs", nullable: true }),
      sf("state", "Estado", "select", {
        inList: false,
        options: opts(TABLE_STATES, { free: "Libre", occupied: "Ocupada", bill: "Cuenta" }),
      }),
      sf("current_order_id", "Pedido actual", "text", { inList: false }),
    ],
  };
}

/** All shipped collections: Productos, the five config, Tarifas, then the floor
 *  (Sala). */
function seedCollections(): SchemaCollection[] {
  return [
    productsCollection(),
    ...configCollections(),
    tariffsCollection(),
    zonesCollection(),
    tablesCollection(),
  ];
}

// ---- the reactive store ----------------------------------------------------

/**
 * The live schema. `CrudScreen` derives its descriptor from this reactive state,
 * so mutating a collection's fields re-renders the collection's screen. Written
 * only through `MockSchemaRepository`; read directly (reactively) by the deriver.
 */
export const schemaState = reactive<{ collections: SchemaCollection[] }>({
  collections: seedCollections(),
});

/** Reset to the shipped schema (used by tests / the editor's ⟲, ticket 02). */
export function resetSchema(): void {
  schemaState.collections = seedCollections();
}

// ---- the mock repository ----------------------------------------------------

function find(key: string): SchemaCollection | undefined {
  return schemaState.collections.find((c) => c.key === key);
}

/** Auto-name a new custom field (`field`, `field2`, …), PB-style. */
function nextFieldKey(col: SchemaCollection): string {
  let n = col.fields.filter((f) => f.key.startsWith("field")).length + 1;
  let name = n === 1 ? "field" : `field${n}`;
  while (col.fields.some((f) => f.key === name)) name = `field${++n}`;
  return name;
}

export class MockSchemaRepository implements SchemaRepository {
  listCollections(): ResultAsync<SchemaCollection[], RepoError> {
    return okAsync([...schemaState.collections]);
  }

  getCollection(key: string): ResultAsync<SchemaCollection, RepoError> {
    const col = find(key);
    return col ? okAsync(col) : errAsync(new NotFoundError("collections", key));
  }

  createCollection(input: NewCollectionInput): ResultAsync<SchemaCollection, RepoError> {
    const key = slugify(input.key || input.title);
    if (!key) return errAsync(new ValidationError("La colección necesita un nombre."));
    if (find(key)) return errAsync(new ValidationError(`Ya existe una colección «${key}».`));
    const col: SchemaCollection = {
      key,
      title: input.title || key,
      icon: input.icon ?? "▦",
      singular: input.singular || input.title || key,
      type: input.type ?? "base",
      system: false,
      ...(input.query != null ? { query: input.query } : {}),
      fields: [],
      hooks: [],
    };
    schemaState.collections = [...schemaState.collections, col];
    return okAsync(col);
  }

  updateCollection(key: string, patch: CollectionPatch): ResultAsync<SchemaCollection, RepoError> {
    const col = find(key);
    if (!col) return errAsync(new NotFoundError("collections", key));
    if (patch.title != null) col.title = patch.title;
    if (patch.icon != null) col.icon = patch.icon;
    if (patch.singular != null) col.singular = patch.singular;
    if (patch.query != null) col.query = patch.query;
    return okAsync(col);
  }

  deleteCollection(key: string): ResultAsync<boolean, RepoError> {
    const col = find(key);
    if (!col) return errAsync(new NotFoundError("collections", key));
    if (col.system) {
      return errAsync(new ValidationError(`«${col.title}» es del sistema y no se puede eliminar.`));
    }
    schemaState.collections = schemaState.collections.filter((c) => c.key !== key);
    return okAsync(true);
  }

  createField(collectionKey: string, field: NewFieldInput): ResultAsync<SchemaField, RepoError> {
    const col = find(collectionKey);
    if (!col) return errAsync(new NotFoundError("collections", collectionKey));
    const key = field.key ? slugify(field.key) : nextFieldKey(col);
    if (col.fields.some((f) => f.key === key)) {
      return errAsync(new ValidationError(`Ya existe un campo «${key}».`));
    }
    const created: SchemaField = { ...field, key, id: fieldId(), system: false };
    col.fields = [...col.fields, created];
    return okAsync(created);
  }

  updateField(
    collectionKey: string,
    id: string,
    patch: FieldPatch,
  ): ResultAsync<SchemaField, RepoError> {
    const col = find(collectionKey);
    if (!col) return errAsync(new NotFoundError("collections", collectionKey));
    const field = col.fields.find((f) => f.id === id);
    if (!field) return errAsync(new NotFoundError(`${collectionKey}.fields`, id));
    // Renaming the stored column is identity — allowed on custom fields only,
    // slugified and unique. Handled ahead of the generic slice (system fields
    // reject it via the allow-list below).
    if (!field.system && patch.key !== undefined) {
      const key = slugify(patch.key);
      if (!key) return errAsync(new ValidationError("El campo necesita un nombre."));
      if (col.fields.some((f) => f !== field && f.key === key)) {
        return errAsync(new ValidationError(`Ya existe un campo «${key}».`));
      }
      field.key = key;
    }
    // A shipped field's identity is locked: only its list/form/default are editable.
    const allowed: (keyof FieldPatch)[] = field.system
      ? ["inList", "inForm", "listOrder", "defaultValue"]
      : (Object.keys(patch) as (keyof FieldPatch)[]);
    const target = field as unknown as Record<string, unknown>;
    for (const k of allowed) {
      if (k === "key") continue; // handled above (slugified + uniqueness-checked)
      if (patch[k] !== undefined) target[k] = patch[k];
    }
    // Replace the fields array so the reactive deriver re-runs.
    col.fields = [...col.fields];
    return okAsync(field);
  }

  deleteField(collectionKey: string, id: string): ResultAsync<boolean, RepoError> {
    const col = find(collectionKey);
    if (!col) return errAsync(new NotFoundError("collections", collectionKey));
    const field = col.fields.find((f) => f.id === id);
    if (!field) return errAsync(new NotFoundError(`${collectionKey}.fields`, id));
    if (field.system) {
      return errAsync(new ValidationError(`«${field.label}» es del sistema y no se puede eliminar.`));
    }
    col.fields = col.fields.filter((f) => f.id !== id);
    return okAsync(true);
  }
}
