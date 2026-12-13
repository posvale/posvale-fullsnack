// The per-collection BINDING registry (ticket 07) — the irreducible code-only
// slice of a `CrudDescriptor` the schema model can't hold, and the honest end of
// the "`CrudDescriptor` becomes data" thesis (ticket 04, Hybrid). Everything a
// schema CAN carry — columns, form fields, labels, defaults — is now authored as
// DATA in the schema store (infrastructure/mock/schema-store.ts) and rendered
// live via crud/schema/derive.ts. What stays here is only what a `SchemaField`
// row cannot serialize:
//   - `useRepo` — the typed generated composable (a Vue composable, not data),
//   - `sort`    — the list's row comparator (a function),
//   - `children`— the modifier-group master-detail sub-editor (the palette defers
//                 nested `children`), and
//   - `path`/`plural`/`gender`/`refLabel` — the code-side wiring the deriver needs
//                 to mount the screen and speak Spanish plurals/gender.
//
// A net-new collection has no binding; derive.ts synthesizes one. When the fog
// this ledger names graduates (a serializable `sort`, a generated composable with
// no cast, a `children` palette type), a binding shrinks further — and `BINDINGS`
// is the precise list of what must graduate before it can retire entirely.
import { useCategories } from "../generated/categories/useCategories";
import { useStations } from "../generated/stations/useStations";
import { useModifierGroups } from "../generated/modifiers/useModifierGroups";
import { useModifiers } from "../generated/modifiers/useModifiers";
import { useTerminals } from "../generated/terminals/useTerminals";
import { usePrinters } from "../generated/printers/usePrinters";
import type { CrudChildren, CrudRepo, CrudRow } from "./types";

/** The code-only slice of a descriptor the schema model can't carry — read by
 *  crud/schema/derive.ts to complete a derived `CrudDescriptor`. */
export interface CollectionBinding {
  /** Route path this collection is mounted at (e.g. "/categorias"). */
  path: string;
  /** Plural, lowercase — Spanish plurals aren't just "+s" (estación→estaciones). */
  plural: string;
  gender: "m" | "f";
  /** Which field labels a row when this collection is a `ref` target. */
  refLabel: string;
  /** The generated composable, adapted to `CrudRepo` (one cast at the call site). */
  useRepo: () => CrudRepo;
  /** Optional client-side list ordering. */
  sort?: (a: CrudRow, b: CrudRow) => number;
  /** Optional master-detail sub-collection edited in the row's modal. */
  children?: CrudChildren;
}

const byNumber = (key: string) => (a: CrudRow, b: CrudRow) =>
  Number(a[key] ?? 0) - Number(b[key] ?? 0);
const byName = (a: CrudRow, b: CrudRow) =>
  String(a.name ?? "").localeCompare(String(b.name ?? ""), "es");

/** Key → binding, for the five shipped config collections. The `as unknown as
 *  CrudRepo` cast is the one seam: a composable returns `Ref<Category[]>`, which
 *  TS won't structurally widen to `Ref<CrudRow[]>` (the index-signature quirk),
 *  so each is cast once here where the shape is known. */
export const BINDINGS: Record<string, CollectionBinding> = {
  categories: {
    path: "/categorias",
    plural: "categorías",
    gender: "f",
    refLabel: "name",
    useRepo: () => useCategories() as unknown as CrudRepo,
    sort: byNumber("sort"),
  },
  stations: {
    path: "/estaciones",
    plural: "estaciones",
    gender: "f",
    refLabel: "name",
    useRepo: () => useStations() as unknown as CrudRepo,
    sort: byName,
  },
  modifierGroups: {
    path: "/modificadores",
    plural: "grupos",
    gender: "m",
    refLabel: "name",
    useRepo: () => useModifierGroups() as unknown as CrudRepo,
    sort: byName,
    // The group's options (the `modifiers` rows) — edited inside the group's
    // modal. Options are reusable across products, so this is the one place
    // they're managed; the product sheet only attaches groups. Price is either a
    // fixed € supplement or a % of the PVP (leave the other at 0/empty). Nested
    // `children` is a code-only presentation the eight-type palette defers, so it
    // stays authored here, not in the schema.
    children: {
      title: "Opciones",
      singular: "opción",
      plural: "opciones",
      gender: "f",
      useRepo: () => useModifiers() as unknown as CrudRepo,
      foreignKey: "group_id",
      sort: byName,
      columns: [
        { key: "name", label: "Nombre" },
        { key: "price_delta_cents", label: "Suplemento", kind: "money", align: "right" },
        { key: "price_delta_pct", label: "%", kind: "number", align: "right" },
      ],
      fields: [
        { key: "name", label: "Nombre", type: "text", required: true },
        { key: "price_delta_cents", label: "Suplemento fijo", type: "money", hint: "Importe que suma/resta al PVP." },
        { key: "price_delta_pct", label: "…o porcentaje del PVP", type: "number", nullable: true, hint: "Ej. −40 para media ración. Deja vacío si usas importe fijo." },
      ],
      blank: () => ({ name: "", price_delta_cents: 0, price_delta_pct: null }),
    },
  },
  terminals: {
    path: "/terminales",
    plural: "terminales",
    gender: "m",
    refLabel: "name",
    useRepo: () => useTerminals() as unknown as CrudRepo,
    sort: byName,
  },
  printers: {
    path: "/impresoras",
    plural: "impresoras",
    gender: "f",
    refLabel: "name",
    useRepo: () => usePrinters() as unknown as CrudRepo,
    sort: byName,
  },
};

/** Path → collection key, for the router and `deriveDescriptorByPath` to resolve
 *  a shipped screen from its route. Rebuilt from each binding's `path`. */
export const BINDING_KEY_BY_PATH: Record<string, string> = Object.fromEntries(
  Object.entries(BINDINGS).map(([key, b]) => [b.path, key]),
);

/** The route paths the five shipped config screens mount at — the router points
 *  each at the generic `CrudScreen`. */
export const BINDING_PATHS: string[] = Object.values(BINDINGS).map((b) => b.path);
