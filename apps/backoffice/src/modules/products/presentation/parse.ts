// Inverse of `euros()` — parse what the user typed in the price field back to
// integer cents: strip es-ES
// thousands dots, treat the comma as the decimal point, round to cents. A price
// input is presentation, so this sits beside `labels.euros`, not in the domain.
export function parseEuros(text: string): number {
  const normalized = String(text).replace(/\./g, "").replace(",", ".");
  const value = Number.parseFloat(normalized);
  return Number.isNaN(value) ? 0 : Math.round(value * 100);
}
