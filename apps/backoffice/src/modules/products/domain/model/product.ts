// The Product domain entity — a bespoke, rule-bearing feature (station routing,
// tax, modifier groups, 86-ing), so it is hand-modelled rather than generated
// (ADR-0005 / frontend-architecture §3). Framework-free: this file imports no
// Vue, no neverthrow, no infrastructure. Fields are the `ep-product` columns in
// PocketBase snake_case, so the real adapter returns identical keys.

/**
 * A product's course — `pase` in the UI. Nullable: drinks and sides have none.
 * Stored as codes (not the Spanish labels) so the option list has one source of
 * truth and the view maps to labels, mirroring the generated `CONTACT_STATUSES`
 * pattern.
 */
export const PRODUCT_COURSES = ["first", "second", "dessert"] as const;
export type ProductCourse = (typeof PRODUCT_COURSES)[number];

/** The editable columns of a product (write surface) — the `ep-product` fields. */
export interface ProductFields {
  sku: string | null;
  name: string;
  price_cents: number;
  tax_rate: number;
  category_id: string;
  station_id: string | null;
  course: ProductCourse | null;
  allergens: string[];
  prep_minutes: number | null;
  half_portion_pct: number | null;
  button_color: string | null;
  visible_in_pos: boolean;
  eighty_sixed_until: string | null;
  active: boolean;
}

/** A persisted product: fields plus PocketBase system fields. */
export interface Product extends ProductFields {
  id: string;
  created: string;
  updated: string;
  collectionId: string;
  collectionName: "products";
}

export type ProductCreate = ProductFields;
export type ProductUpdate = Partial<ProductFields>;

/**
 * The IVA rates a product may carry, in the proto's picker order (10 % is the
 * hospitality default). A closed set the domain owns: `validateProductFields`
 * rejects anything outside it, and the sheet's select renders exactly these.
 */
export const TAX_RATES = [10, 21, 4, 0] as const;
export type TaxRate = (typeof TAX_RATES)[number];

/**
 * The EU-14 allergens the comanda must surface, stored verbatim as the diner-
 * facing Spanish labels (the seed does the same) — there is no code/label split
 * here, the label *is* the stored value, so the option list lives in the domain.
 */
export const ALLERGENS = [
  "Gluten",
  "Lácteos",
  "Huevo",
  "Pescado",
  "Crustáceos",
  "Frutos secos",
  "Soja",
  "Sulfitos",
] as const;

/** The default % of PVP a media ración costs when first enabled (proto: 60). */
export const DEFAULT_HALF_PORTION_PCT = 60;

/**
 * A blank product for the "+ Nuevo producto" sheet — the business defaults for a
 * fresh record. `category_id`/`station_id` are left unset because they must point
 * at real rows; the view-model fills them from the first loaded option.
 */
export function blankProductFields(): ProductFields {
  return {
    sku: null,
    name: "",
    price_cents: 0,
    tax_rate: 10,
    category_id: "",
    station_id: null,
    course: null,
    allergens: [],
    prep_minutes: null,
    half_portion_pct: null,
    button_color: null,
    visible_in_pos: true,
    eighty_sixed_until: null,
    active: true,
  };
}

/**
 * When a product is 86'd ("agotado hoy"), it stays unavailable until the next
 * service close — 05:00 local, past midnight — then reverts on its own (the sheet
 * hint: "se restablece al cierre"). Returns that instant as an ISO string for
 * `eighty_sixed_until`; `productState` reads it back.
 */
export function eightySixUntil(now: Date = new Date()): string {
  const close = new Date(now);
  close.setHours(5, 0, 0, 0);
  if (close.getTime() <= now.getTime()) {
    close.setDate(close.getDate() + 1);
  }
  return close.toISOString();
}

/**
 * The product write rules, as a pure check returning the first problem's message
 * (or null when valid) — framework-free so it stays in the model; the SaveProduct
 * use-case wraps a non-null result in a `ValidationError`.
 */
export function validateProductFields(fields: ProductFields): string | null {
  if (!fields.name.trim()) return "El nombre del producto es obligatorio.";
  if (fields.price_cents < 0) return "El precio no puede ser negativo.";
  if (!fields.category_id) return "Selecciona una categoría.";
  if (!(TAX_RATES as readonly number[]).includes(fields.tax_rate)) {
    return "El tipo de IVA no es válido.";
  }
  return null;
}

/**
 * The catalogue-list status shown as the estado badge (visible / oculto / 86).
 * There is no `status` column — it is derived from the two flags the backend
 * stores, so the rule lives here in the domain, not baked into the view.
 */
export const PRODUCT_STATES = ["visible", "hidden", "eighty_sixed"] as const;
export type ProductState = (typeof PRODUCT_STATES)[number];

/** Derive a product's list status at a given instant (defaults to now). */
export function productState(
  product: Product,
  atIso: string = new Date().toISOString(),
): ProductState {
  if (product.eighty_sixed_until && product.eighty_sixed_until > atIso) {
    return "eighty_sixed";
  }
  return product.visible_in_pos ? "visible" : "hidden";
}
