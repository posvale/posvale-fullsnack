// The 9-tool catalog inventory (ticket 03), authored via `defineAction` over a
// single zod schema each (ticket 04 §1, §8). 1 read + 8 writes; gate = money OR
// bulk (4 gated / 5 auto). Every write rides the rule-bearing `SaveProduct`
// through `ctx` — "the agent did it" and "the user did it" hit the same seam.
// Framework-free: no SDK, no Vue, no container. The driver binds this array.
import { errAsync, ResultAsync } from "neverthrow";
import { z } from "zod/v4";
import { ValidationError, type RepoError } from "../../../shared/errors";
import {
  blankProductFields,
  eightySixUntil,
  PRODUCT_COURSES,
  PRODUCT_STATES,
  type Product,
  type ProductFields,
} from "../../products/domain/model/product";
import { PRICE_OPS, ROUND_MODES } from "../../tariffs/domain/price-change";
import {
  matchesSelector,
  resolveBulk,
  type BulkChange,
  type BulkOp,
  type BulkSelector,
} from "../domain/resolve-bulk";
import { defineAction, type Action, type ActionResult } from "../domain/action";
import type { CatalogContext } from "../domain/catalog-context";

// ---- shared zod pieces -----------------------------------------------------

// `z.enum` over the domain's readonly tuples — the model sees exactly the allowed
// values, single-sourced from the model layer.
const courseEnum = z.enum(PRODUCT_COURSES);
const stateEnum = z.enum(PRODUCT_STATES);
// The IVA rates are a numeric closed set (TAX_RATES); a literal union shows the
// model the allowed values (`SaveProduct.validateProductFields` re-checks too).
const taxRateSchema = z
  .union([z.literal(10), z.literal(21), z.literal(4), z.literal(0)])
  .describe("Tipo de IVA en %: 10, 21, 4 o 0");

/** The structured selector shared by `listProducts` and the bulk ops — fields AND
 *  together; never free text (ticket 03's trust boundary). */
const selectorSchema = z
  .object({
    category_id: z.string().optional(),
    station_id: z.string().optional(),
    course: courseEnum.optional(),
    state: stateEnum.optional(),
  })
  .describe("Selector estructurado (los campos se combinan con AND)");

/** `listProducts`' filter = the selector plus a by-id fold for single detail. */
const filterSchema = z.object({
  id: z.string().optional().describe("Id de un producto concreto (devuelve su ficha)"),
  category_id: z.string().optional(),
  station_id: z.string().optional(),
  course: courseEnum.optional(),
  state: stateEnum.optional().describe("visible | hidden | eighty_sixed"),
});

/** The reprice change — reuses `price-change.ts` ops (ticket 04 §6). */
const changeSchema = z.object({
  op: z.enum(PRICE_OPS).describe(
    "discount_pct | increase_pct | delta_fixed | set_fixed",
  ),
  amount: z
    .number()
    .describe("Porcentaje para los *_pct; CÉNTIMOS para los *_fixed"),
  round: z.enum(ROUND_MODES).optional().describe("Redondeo; por defecto none"),
});

// ---- helpers ---------------------------------------------------------------

/** Strip a persisted product back to its editable fields (clones `allergens`),
 *  so a merge never leaks the PocketBase system fields into a write. */
function toFields(p: Product): ProductFields {
  return {
    sku: p.sku,
    name: p.name,
    price_cents: p.price_cents,
    tax_rate: p.tax_rate,
    category_id: p.category_id,
    station_id: p.station_id,
    course: p.course,
    allergens: [...p.allergens],
    prep_minutes: p.prep_minutes,
    half_portion_pct: p.half_portion_pct,
    button_color: p.button_color,
    visible_in_pos: p.visible_in_pos,
    eighty_sixed_until: p.eighty_sixed_until,
    active: p.active,
  };
}

/** Reject a hallucinated categoría/estación id before it reaches the store —
 *  `SaveProduct` only checks category_id is non-empty, so this closes the gap
 *  using the injected reference maps (structured, bounded, retryable). */
function refProblem(fields: ProductFields, ctx: CatalogContext): string | null {
  if (fields.category_id && !ctx.categoryNames.has(fields.category_id)) {
    return `No existe la categoría «${fields.category_id}».`;
  }
  if (fields.station_id && !ctx.stationNames.has(fields.station_id)) {
    return `No existe la estación «${fields.station_id}».`;
  }
  return null;
}

/**
 * The ONE single-product write helper (ticket 04 §2): read → merge a pre-shaped
 * patch → validate refs → `SaveProduct.execute`. Backs all four single-product
 * write verbs; validating the MERGED product is a feature (a patch that would
 * leave the product invalid is rejected, not silently written). `SaveProduct`
 * itself stays untouched.
 */
function patchProduct(
  id: string,
  patch: Partial<ProductFields>,
  ctx: CatalogContext,
): ResultAsync<ActionResult, RepoError> {
  return ctx
    .getById(id)
    .andThen((current) => {
      const merged: ProductFields = { ...toFields(current), ...patch };
      const problem = refProblem(merged, ctx);
      if (problem) return errAsync(new ValidationError(problem));
      return ctx.saveProduct(id, merged);
    })
    .map((product): ActionResult => ({ kind: "product", product }));
}

/**
 * Commit a gated bulk op. Re-resolves the selector over the CURRENT catalog (so
 * it agrees with the preview by construction, ticket 04 §5), then writes each
 * matched product through the same `SaveProduct` seam. A 0-row selector is a
 * valid no-op, not an error.
 */
function commitBulk(
  op: BulkOp,
  selector: BulkSelector,
  ctx: CatalogContext,
  change?: BulkChange,
): ResultAsync<ActionResult, RepoError> {
  return ctx.getAll().andThen((catalog) => {
    const rows = resolveBulk(op, selector, catalog, change);
    const byId = new Map(catalog.map((p) => [p.id, p]));
    const writes = rows.map((row) => {
      const current = byId.get(row.id)!;
      const patch: Partial<ProductFields> =
        op === "reprice"
          ? { price_cents: row.new_price_cents ?? current.price_cents }
          : op === "86"
            ? { eighty_sixed_until: eightySixUntil() }
            : { eighty_sixed_until: null };
      return ctx.saveProduct(row.id, { ...toFields(current), ...patch });
    });
    return ResultAsync.combine(writes).map((): ActionResult => ({
      kind: "bulk-result",
      op,
      affected: rows.length,
      rows,
    }));
  });
}

// ---- the 9 tools -----------------------------------------------------------

/** 1 — listProducts (read, auto). Grounds the model, resolves names→ids, and
 *  previews which rows a selector will hit. Folds single-product detail (by id). */
const listProducts = defineAction({
  name: "listProducts",
  description:
    "Lista los productos del catálogo. Sin filtro devuelve todos; con `id` devuelve la ficha de ese producto; los demás campos (category_id, station_id, course, state) filtran y se combinan con AND. Úsalo para orientarte, resolver nombres a ids y previsualizar a qué productos afectará una operación en bloque.",
  schema: filterSchema,
  needsApproval: false,
  run: (args, ctx) => {
    if (args.id != null) {
      return ctx
        .getById(args.id)
        .map((product): ActionResult => ({ kind: "product", product }));
    }
    return ctx.getAll().map((all): ActionResult => {
      const products = all.filter((p) => matchesSelector(p, args));
      const hasFilter =
        args.category_id != null ||
        args.station_id != null ||
        args.course != null ||
        args.state != null;
      return {
        kind: "product-list",
        products,
        filter: hasFilter ? args : undefined,
      };
    });
  },
});

/** 2 — createProduct (write, auto). Rule-bearing via `SaveProduct`. Additive and
 *  easily hidden → low harm, so it auto-runs (ticket 03). */
const createProduct = defineAction({
  name: "createProduct",
  description:
    "Crea un producto nuevo. El precio va en CÉNTIMOS de euro (850 = 8,50 €). `category_id` debe ser un id real (ver el mapa de categorías); `station_id` y `course` son opcionales. Se validan las reglas del producto antes de guardar.",
  schema: z.object({
    name: z.string().min(1).describe("Nombre del producto"),
    price_cents: z.number().int().min(0).describe("Precio en CÉNTIMOS (850 = 8,50 €)"),
    tax_rate: taxRateSchema,
    category_id: z.string().describe("Id de la categoría"),
    station_id: z.string().nullable().optional().describe("Id de la estación, o null"),
    course: courseEnum.nullable().optional().describe("Pase: first | second | dessert, o null"),
    allergens: z.array(z.string()).optional().describe("Etiquetas de alérgenos"),
    prep_minutes: z.number().int().min(0).nullable().optional(),
    half_portion_pct: z.number().int().min(0).max(100).nullable().optional(),
    button_color: z.string().nullable().optional(),
    visible_in_pos: z.boolean().optional().describe("Visible en el TPV (por defecto true)"),
  }),
  needsApproval: false,
  run: (args, ctx) => {
    const merged: ProductFields = {
      ...blankProductFields(),
      name: args.name,
      price_cents: args.price_cents,
      tax_rate: args.tax_rate,
      category_id: args.category_id,
      station_id: args.station_id ?? null,
      course: args.course ?? null,
      allergens: args.allergens ?? [],
      prep_minutes: args.prep_minutes ?? null,
      half_portion_pct: args.half_portion_pct ?? null,
      button_color: args.button_color ?? null,
      visible_in_pos: args.visible_in_pos ?? true,
    };
    const problem = refProblem(merged, ctx);
    if (problem) return errAsync(new ValidationError(problem));
    return ctx
      .saveProduct(null, merged)
      .map((product): ActionResult => ({ kind: "product", product }));
  },
});

/** 3 — updateProduct (write, auto). The general editor for the reversible fields.
 *  Price is intentionally ABSENT (that is the gated `repriceProduct`); so is the
 *  86 state (its own verbs). */
const updateProduct = defineAction({
  name: "updateProduct",
  description:
    "Edita los campos reversibles de un producto (renombrar, recategorizar, reasignar estación/pase, IVA, alérgenos, media ración, color, y visibilidad en el TPV con `visible_in_pos`; `active:false` lo descataloga, reversible). NO cambia el precio (usa repriceProduct) ni el estado 86 (usa eightySixProduct / unEightySixProduct). `patch` es parcial: incluye solo los campos a cambiar.",
  schema: z.object({
    id: z.string(),
    patch: z
      .object({
        name: z.string().min(1).optional(),
        category_id: z.string().optional(),
        station_id: z.string().nullable().optional(),
        course: courseEnum.nullable().optional(),
        tax_rate: taxRateSchema.optional(),
        allergens: z.array(z.string()).optional(),
        prep_minutes: z.number().int().min(0).nullable().optional(),
        half_portion_pct: z.number().int().min(0).max(100).nullable().optional(),
        button_color: z.string().nullable().optional(),
        visible_in_pos: z.boolean().optional(),
        active: z.boolean().optional(),
      })
      .describe("Campos a modificar (parcial)"),
  }),
  needsApproval: false,
  run: (args, ctx) => patchProduct(args.id, args.patch, ctx),
});

/** 4 — repriceProduct (write, 🔒 gate). Carved out of updateProduct because money
 *  is the one field whose approval policy differs. Absolute set, in cents. */
const repriceProduct = defineAction({
  name: "repriceProduct",
  description:
    "Cambia el precio de UN producto a un valor absoluto en CÉNTIMOS (990 = 9,90 €). Operación con dinero → requiere confirmación; el preview muestra precio actual → nuevo.",
  schema: z.object({
    id: z.string(),
    new_price_cents: z.number().int().min(0).describe("Nuevo precio en CÉNTIMOS"),
  }),
  needsApproval: true,
  preview: (args, ctx) =>
    ctx.getById(args.id).map((p): ActionResult => ({
      kind: "bulk-preview",
      op: "reprice",
      rows: [
        {
          id: p.id,
          name: p.name,
          old_price_cents: p.price_cents,
          new_price_cents: args.new_price_cents,
        },
      ],
    })),
  run: (args, ctx) => patchProduct(args.id, { price_cents: args.new_price_cents }, ctx),
});

/** 5 — eightySixProduct (write, auto). A domain mechanic (computes the auto-revert
 *  instant), reversible + self-expiring + the most common quick action. */
const eightySixProduct = defineAction({
  name: "eightySixProduct",
  description:
    "Marca un producto como 86 (agotado hoy). Se restablece solo al cierre (05:00). Reversible con unEightySixProduct.",
  schema: z.object({ id: z.string() }),
  needsApproval: false,
  run: (args, ctx) => patchProduct(args.id, { eighty_sixed_until: eightySixUntil() }, ctx),
});

/** 6 — unEightySixProduct (write, auto). Purely restorative. */
const unEightySixProduct = defineAction({
  name: "unEightySixProduct",
  description: "Quita el 86 de un producto: vuelve a estar disponible.",
  schema: z.object({ id: z.string() }),
  needsApproval: false,
  run: (args, ctx) => patchProduct(args.id, { eighty_sixed_until: null }, ctx),
});

/** 7 — bulkEightySix (write, 🔒 gate). Set-based blast radius → confirm the
 *  resolved set. */
const bulkEightySix = defineAction({
  name: "bulkEightySix",
  description:
    "Marca como 86 todos los productos que cumplen el selector (p. ej. todos los postres). Operación en bloque → requiere confirmación con el conjunto resuelto.",
  schema: z.object({ selector: selectorSchema }),
  needsApproval: true,
  preview: (args, ctx) =>
    ctx.getAll().map((catalog): ActionResult => ({
      kind: "bulk-preview",
      op: "86",
      rows: resolveBulk("86", args.selector, catalog),
    })),
  run: (args, ctx) => commitBulk("86", args.selector, ctx),
});

/** 8 — bulkUnEightySix (write, 🔒 gate). Bulk = always confirm; the preview
 *  surfaces products that were intentionally 86'd. */
const bulkUnEightySix = defineAction({
  name: "bulkUnEightySix",
  description:
    "Quita el 86 de todos los productos que cumplen el selector. Operación en bloque → requiere confirmación con el conjunto resuelto.",
  schema: z.object({ selector: selectorSchema }),
  needsApproval: true,
  preview: (args, ctx) =>
    ctx.getAll().map((catalog): ActionResult => ({
      kind: "bulk-preview",
      op: "un86",
      rows: resolveBulk("un86", args.selector, catalog),
    })),
  run: (args, ctx) => commitBulk("un86", args.selector, ctx),
});

/** 9 — bulkReprice (write, 🔒 gate). The highest blast radius (money × rows). Its
 *  confirm renders the resolved old→new price per product before applying. */
const bulkReprice = defineAction({
  name: "bulkReprice",
  description:
    "Cambia el precio de todos los productos que cumplen el selector según un cálculo (p. ej. subir un 10 % todas las bebidas). El preview muestra precio actual → nuevo por producto. Operación con dinero y en bloque → requiere confirmación.",
  schema: z.object({ selector: selectorSchema, change: changeSchema }),
  needsApproval: true,
  preview: (args, ctx) =>
    ctx.getAll().map((catalog): ActionResult => ({
      kind: "bulk-preview",
      op: "reprice",
      rows: resolveBulk("reprice", args.selector, catalog, args.change),
    })),
  run: (args, ctx) => commitBulk("reprice", args.selector, ctx, args.change),
});

/**
 * The flat registry the driver binds (ticket 04 §8). Order is the tool-list order
 * the model sees: the read tool first, then single-product writes, then bulk.
 */
export const catalogActions: Action[] = [
  listProducts,
  createProduct,
  updateProduct,
  repriceProduct,
  eightySixProduct,
  unEightySixProduct,
  bulkEightySix,
  bulkUnEightySix,
  bulkReprice,
];
