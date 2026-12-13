// Representative canvas data for the designer's live preview — NOT persisted and
// NOT the real menu. It's the editor chrome that lets an admin see the sale screen
// populated while they design it, transcribed from the validated proto. Binding a
// component to real data (the schema's products / a family) is still map fog
// (posvale-sellscreen-designer «Not yet specified»); until then the canvas shows
// this stand-in, exactly as the proto did.

export interface SampleCategory {
  id: string;
  name: string;
  /** Product count, shown as the rail's `showCounts` badge. */
  n: number;
}

export interface SampleProduct {
  name: string;
  /** Price, formatted es-ES (comma decimal) as it appears on the tile. */
  price: string;
  /** VAT rate label (percent). */
  tax: string;
}

export interface SampleLine {
  qty: number;
  name: string;
  /** Modifier / note line under the product, or "" for none. */
  mods: string;
  total: string;
}

export const CATS: SampleCategory[] = [
  { id: "entrantes", name: "Entrantes", n: 6 },
  { id: "principales", name: "Principales", n: 6 },
  { id: "postres", name: "Postres", n: 4 },
  { id: "bebidas", name: "Bebidas", n: 6 },
];

/** Accent swatch per category, echoed on each tile. */
export const SWATCH: Record<string, string> = {
  entrantes: "#C6863C",
  principales: "#B23A2E",
  postres: "#8A6FB0",
  bebidas: "#2E7DA6",
};

export const PRODUCTS: Record<string, SampleProduct[]> = {
  entrantes: [
    { name: "Croquetas de jamón", price: "9,50", tax: "10" },
    { name: "Ensalada de la casa", price: "8,00", tax: "10" },
    { name: "Pulpo a la gallega", price: "18,50", tax: "10" },
    { name: "Gambas al ajillo", price: "12,40", tax: "10" },
    { name: "Pimientos de Padrón", price: "6,20", tax: "10" },
    { name: "Boquerones", price: "7,20", tax: "10" },
  ],
  principales: [
    { name: "Solomillo de ternera", price: "22,00", tax: "10" },
    { name: "Entrecot a la brasa", price: "24,50", tax: "10" },
    { name: "Merluza a la plancha", price: "17,00", tax: "10" },
    { name: "Bacalao confitado", price: "19,00", tax: "10" },
    { name: "Tortilla de patatas", price: "6,50", tax: "10" },
    { name: "Arroz negro", price: "16,00", tax: "10" },
  ],
  postres: [
    { name: "Tarta de queso", price: "5,50", tax: "10" },
    { name: "Flan casero", price: "4,50", tax: "10" },
    { name: "Helado, 3 bolas", price: "4,80", tax: "10" },
    { name: "Fruta de temporada", price: "4,20", tax: "10" },
  ],
  bebidas: [
    { name: "Copa de vino tinto", price: "3,20", tax: "21" },
    { name: "Vermut de grifo", price: "3,50", tax: "21" },
    { name: "Caña", price: "2,20", tax: "21" },
    { name: "Refresco", price: "2,50", tax: "21" },
    { name: "Agua mineral", price: "1,80", tax: "10" },
    { name: "Café solo", price: "1,50", tax: "10" },
  ],
};

/** The representative open ticket shown in the order panel. */
export const ORDER: SampleLine[] = [
  { qty: 1, name: "Croquetas de jamón", mods: "media ración · sin cebolla", total: "5,70" },
  { qty: 2, name: "Caña", mods: "", total: "4,40" },
  { qty: 1, name: "Pulpo a la gallega", mods: "", total: "18,50" },
];

/** The ticket totals block, matching ORDER above. */
export const TOTALS = {
  base: "25,99 €",
  vat10: "2,15 €",
  vat21: "0,46 €",
  grand: "28,60 €",
} as const;

/** Products shown for the grid, honoring a fixed family or the active category. */
export function gridProducts(family: string, activeCat: string): SampleProduct[] {
  if (family === "all") return PRODUCTS[activeCat] ?? [];
  return PRODUCTS[family] ?? PRODUCTS[activeCat] ?? [];
}
