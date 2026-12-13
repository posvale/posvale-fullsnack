// Euros ⇄ integer cents for the generic CRUD kit's `money` field/column. Money is
// stored as cents everywhere (the collections' `*_cents` columns); the UI edits
// euros. `eurosToCents` mirrors the products sheet's `parseEuros` (es-ES: dots are
// thousands separators, the comma is the decimal) so money reads and writes the
// same across the backoffice.

/** "2,00" → 200. Empty / unparseable → 0. */
export function eurosToCents(text: string): number {
  const normalized = String(text).replace(/\./g, "").replace(",", ".");
  const value = Number.parseFloat(normalized);
  return Number.isNaN(value) ? 0 : Math.round(value * 100);
}

/** 200 → "2,00" (es-ES, two decimals, no currency symbol). */
export function centsToEuros(cents: number): string {
  return (Number(cents) / 100).toLocaleString("es-ES", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}
