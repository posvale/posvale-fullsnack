// The catalog read model the venta grid renders — a lean projection (not the
// backoffice's rule-bearing `ep-product`), matching the proto's `PRODUCTS` /
// `*_MODS` shapes 1:1 (sell-tender-terminal.html:463–500). Framework-free.
// Money is integer cents, tax an integer percent, both stored tax-inclusive.

/**
 * One option of a radio (single-choice) group. Two pricing modes (FrontRest
 * ticket 03 — a sell-format IS a radio option):
 *  - `factor` scales the base price (1 = full, 0.6 = media ración — a clean
 *    fraction *is* the intended price);
 *  - `setPriceCents` **sets** an absolute tax-inclusive price, overriding the
 *    base (a 300 € bottle's chupito is priced ~3,00 € for margin, not 300 ×
 *    0.04). Per-article, per-rate — real drink pricing isn't a clean fraction.
 * When `setPriceCents` is present it wins; otherwise `factor` applies.
 */
export interface RadioOpt {
  id: string;
  name: string;
  /** Multiplier on the base price (1 = full, 0.6 = media ración). */
  factor: number;
  /** Absolute tax-inclusive price in cents; overrides `factor` when set. */
  setPriceCents?: number;
  /**
   * Reserved stock slot (ticket 03 §5): the fraction of the base unit this
   * format consumes (a bottle yielding 25 shots → 0.04). Captured but **not
   * built** — pricing/selection only; the future stock effort reads it.
   */
  portionFraction?: number;
}

/** One option of a check (multi-choice) group — adds a flat delta in cents. */
export interface CheckOpt {
  id: string;
  name: string;
  /** Cents added when the option is checked (0 = free, e.g. "sin cebolla"). */
  delta: number;
}

/** A single-choice modifier group; the first option is the default selection.
 * A **format** group (ticket 03) is a required single-select whose options price
 * the serving size (chupito / copa / botella; entera / media). `format: true`
 * forces an explicit tap on add — no silent pre-pick — because the sizes differ
 * materially in price. */
export interface RadioGroup {
  id: string;
  name: string;
  type: "radio";
  required?: boolean;
  /** This is a sell-format group — forces an explicit choice, no default pick. */
  format?: boolean;
  opts: RadioOpt[];
}

/** A multi-choice modifier group; each checked option adds its delta. */
export interface CheckGroup {
  id: string;
  name: string;
  type: "check";
  required?: boolean;
  opts: CheckOpt[];
}

/**
 * A product's modifier groups — a discriminated union on `type` so `computeMod`
 * knows an opt carries a `factor` (radio) or a `delta` (check) without casts.
 */
export type ModGroup = RadioGroup | CheckGroup;

/** A sellable product tile. `out` is the 86 (agotado) flag; `mods` opts it into
 * the modifier sheet. */
export interface Product {
  id: string;
  /** Owning category id (`Category.id`). */
  cat: string;
  name: string;
  /** Unit price, integer cents, tax-inclusive. */
  price: number;
  /** IVA rate, integer percent (10 / 21 / …). */
  tax: number;
  /** 86'd today — tile is dashed and unbuyable. */
  out?: boolean;
  /** Modifier groups — presence flips the tile into "Opciones" mode. */
  mods?: ModGroup[];
}

/**
 * The live choice inside the modifier sheet: the selected option per radio
 * group, and the on/off state per check option. Kept separate from the product
 * so the sheet is pure UI state over an immutable catalog entry.
 */
export interface ModifierSelection {
  /** groupId → selected optId. */
  radio: Record<string, string>;
  /** optId → checked. */
  checks: Record<string, boolean>;
}

/** The opening selection for a product's sheet: each ordinary radio group
 * defaults to its first option (proto: `g.opts[0].id`), no checks on. A
 * **format** group is left unset (ticket 03 §7) — the POS forces an explicit tap
 * because the sizes differ materially in price. */
export function defaultSelection(product: Product): ModifierSelection {
  const radio: Record<string, string> = {};
  for (const g of product.mods ?? []) {
    const first = g.opts[0];
    if (g.type === "radio" && !g.format && first) radio[g.id] = first.id;
  }
  return { radio, checks: {} };
}

/**
 * The price a single **format** option lands the line at (ticket 03): an absolute
 * `setPriceCents` wins (Ron: chupito 3,00 / copa 6,50 / botella 30,00), otherwise
 * the base scaled by `factor` (Croquetas: media = 950 × 0.6 → 5,70). This is the
 * per-option figure the modifier sheet shows at tap time so the operator sees the
 * price *before* committing — format prices differ materially, so there's no
 * silent pre-pick. Only meaningful for format-group options.
 */
export function formatOptionPrice(product: Product, opt: RadioOpt): number {
  return opt.setPriceCents != null
    ? opt.setPriceCents
    : Math.round(product.price * opt.factor);
}

/**
 * Whether every **format** group on the product has an explicit selection
 * (ticket 03): the gate the modifier sheet's "Añadir" waits on. Ordinary radio
 * groups default to their first option so they never block; a format group is
 * left unset by `defaultSelection`, so this is `false` until the operator taps a
 * size. Products with no format group are always satisfied.
 */
export function formatsChosen(
  product: Product,
  selection: ModifierSelection,
): boolean {
  for (const g of product.mods ?? []) {
    if (g.type === "radio" && g.format && !selection.radio[g.id]) return false;
  }
  return true;
}

/**
 * Resolve a selection into the line's unit price and modifier labels, mirroring
 * the proto's `computeMod` (sell-tender-terminal.html:685): a non-unit radio
 * factor scales the price (rounded to whole cents) and contributes a label; each
 * checked option adds its delta and its label. Labels are lower-cased, so the
 * line key and the order pane read like the proto ("media ración · extra jamón").
 */
export function computeModifier(
  product: Product,
  selection: ModifierSelection,
): { price: number; labels: string[] } {
  let price = product.price;
  const labels: string[] = [];
  for (const g of product.mods ?? []) {
    if (g.type === "radio") {
      const opt = g.opts.find((o) => o.id === selection.radio[g.id]);
      if (!opt) continue;
      if (opt.setPriceCents != null) {
        // Absolute set-price (a sell-format) — overrides the base; always labels.
        price = opt.setPriceCents;
        labels.push(opt.name.toLowerCase());
      } else if (opt.factor !== 1) {
        price = Math.round(price * opt.factor);
        labels.push(opt.name.toLowerCase());
      }
    } else {
      for (const o of g.opts) {
        if (selection.checks[o.id]) {
          price += o.delta;
          labels.push(o.name.toLowerCase());
        }
      }
    }
  }
  return { price, labels };
}
