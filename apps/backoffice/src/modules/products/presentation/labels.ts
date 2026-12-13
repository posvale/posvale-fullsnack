// Presentation-only mappings for the products list/sheet: domain codes → the
// Spanish labels the UI shows, and money formatting. Kept out of the domain
// model (which stores codes, not labels — see product.ts) so the view has one
// source of truth for how a product reads on screen.
import { PRODUCT_COURSES, type ProductCourse, type ProductState } from "../domain/model/product";

/** `pase` — course code → the label shown in the table and sheet. */
const COURSE_LABELS: Record<ProductCourse, string> = {
  first: "Primero",
  second: "Segundo",
  dessert: "Postre",
};

/** Course label, or the em-dash the proto shows for drinks/sides (no course). */
export function courseLabel(course: ProductCourse | null): string {
  return course == null ? "—" : COURSE_LABELS[course];
}

/**
 * The sheet's Pase `<select>` options, leading with the "—" (null course) the
 * proto offers for drinks/sides, then the three courses in service order.
 */
export const COURSE_OPTIONS: { value: ProductCourse | null; label: string }[] = [
  { value: null, label: "—" },
  ...PRODUCT_COURSES.map((c) => ({ value: c, label: COURSE_LABELS[c] })),
];

/**
 * The button-colour swatch palette offered in the sheet — a brand/presentation
 * choice, not a domain rule, so it lives here (the proto's COLORS). `null` is the
 * "sin color" option, rendered as the ∅ swatch.
 */
export const PRODUCT_COLORS = [
  "#12715A",
  "#BC5A28",
  "#3C79A0",
  "#8A5CA6",
  "#B23A2E",
  "#B57A1E",
] as const;

/** The estado badge: label + the proto pill modifier class (`on`/`off`/`eightysix`). */
export function stateBadge(state: ProductState): { label: string; kind: "on" | "off" | "eightysix" } {
  switch (state) {
    case "eighty_sixed":
      return { label: "86 · Agotado", kind: "eightysix" };
    case "hidden":
      return { label: "Oculto", kind: "off" };
    case "visible":
      return { label: "Visible", kind: "on" };
  }
}

/** Cents → "9,50" in es-ES (the € sign is drawn by the view, as in the proto). */
export function euros(cents: number): string {
  return (cents / 100).toLocaleString("es-ES", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}
