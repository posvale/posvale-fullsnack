// The venta carta seed — the proto's 4 categories + 22 products, copied 1:1 from
// sell-tender-terminal.html:456–500. `arroznegro` is 86'd (`out: true`) and
// `croquetas` carries `CROQ_MODS` (a required media/entera radio + free/paid
// extras). Values are verbatim so the grid, prices and IVA match the approved
// mockup. This is a lean read model, so — unlike the backoffice product seed —
// there are no PocketBase system fields; the PocketBase adapter will add them.
import type { Category } from "../../../domain/model/category";
import type { ModGroup, Product } from "../../../domain/model/product";

export const seedCategories: Category[] = [
  { id: "entrantes", name: "Entrantes" },
  { id: "principales", name: "Principales" },
  { id: "postres", name: "Postres" },
  { id: "bebidas", name: "Bebidas" },
];

const CROQ_MODS: ModGroup[] = [
  {
    // Media ración is now a sell-format group (ticket 03): the retired
    // `half_portion_pct` fact, re-expressed as an Entera/Media format priced by
    // `factor` (a clean fraction *is* the intended price here).
    id: "racion",
    name: "Formato",
    type: "radio",
    required: true,
    format: true,
    opts: [
      { id: "entera", name: "Ración entera", factor: 1 },
      { id: "media", name: "Media ración", factor: 0.6 },
    ],
  },
  {
    id: "extras",
    name: "Extras",
    type: "check",
    opts: [
      { id: "sincebolla", name: "Sin cebolla", delta: 0 },
      { id: "extrajamon", name: "Extra jamón", delta: 200 },
    ],
  },
];

export const seedProducts: Product[] = [
  { id: "croquetas", cat: "entrantes", name: "Croquetas de jamón ibérico", price: 950, tax: 10, mods: CROQ_MODS },
  { id: "ensalada", cat: "entrantes", name: "Ensalada de la casa", price: 800, tax: 10 },
  { id: "pulpo", cat: "entrantes", name: "Pulpo a la gallega", price: 1850, tax: 10 },
  { id: "gambas", cat: "entrantes", name: "Gambas al ajillo", price: 1240, tax: 10 },
  { id: "padron", cat: "entrantes", name: "Pimientos de Padrón", price: 620, tax: 10 },
  { id: "boquerones", cat: "entrantes", name: "Boquerones en vinagre", price: 720, tax: 10 },

  { id: "solomillo", cat: "principales", name: "Solomillo de ternera", price: 2200, tax: 10 },
  { id: "entrecot", cat: "principales", name: "Entrecot a la brasa", price: 2450, tax: 10 },
  { id: "merluza", cat: "principales", name: "Merluza a la plancha", price: 1700, tax: 10 },
  { id: "bacalao", cat: "principales", name: "Bacalao confitado", price: 1900, tax: 10 },
  { id: "tortilla", cat: "principales", name: "Tortilla de patatas", price: 650, tax: 10 },
  { id: "arroznegro", cat: "principales", name: "Arroz negro", price: 1600, tax: 10, out: true },

  { id: "tarta", cat: "postres", name: "Tarta de queso", price: 550, tax: 10 },
  { id: "flan", cat: "postres", name: "Flan casero", price: 450, tax: 10 },
  { id: "helado", cat: "postres", name: "Helado, 3 bolas", price: 480, tax: 10 },
  { id: "fruta", cat: "postres", name: "Fruta de temporada", price: 420, tax: 10 },

  { id: "vino", cat: "bebidas", name: "Copa de vino tinto", price: 320, tax: 21 },
  { id: "vermut", cat: "bebidas", name: "Vermut de grifo", price: 350, tax: 21 },
  { id: "cana", cat: "bebidas", name: "Caña", price: 220, tax: 21 },
  { id: "refresco", cat: "bebidas", name: "Refresco", price: 250, tax: 21 },
  { id: "agua", cat: "bebidas", name: "Agua mineral", price: 180, tax: 10 },
  { id: "cafe", cat: "bebidas", name: "Café solo", price: 150, tax: 10 },
  {
    // A spirit sold in three sell-formats at absolute prices (ticket 03 §3): the
    // base 3000 € botella yields ~16 copas / ~25 chupitos, but each format is
    // priced for margin, not as a fraction. `portionFraction` is the reserved
    // stock slot (§5) — captured, wired to nothing yet.
    id: "ron",
    cat: "bebidas",
    name: "Ron añejo",
    price: 3000,
    tax: 21,
    mods: [
      {
        id: "formato",
        name: "Formato",
        type: "radio",
        required: true,
        format: true,
        opts: [
          { id: "chupito", name: "Chupito", factor: 1, setPriceCents: 300, portionFraction: 0.04 },
          { id: "copa", name: "Copa", factor: 1, setPriceCents: 650, portionFraction: 0.0625 },
          { id: "botella", name: "Botella", factor: 1, setPriceCents: 3000, portionFraction: 1 },
        ],
      },
    ],
  },
];
