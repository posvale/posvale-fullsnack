// Money is integer cents everywhere in the frontoffice — no floats cross the
// domain. This is the one place cents become display strings and the one place
// tax is split out of an inclusive gross. Spanish (es-ES) formatting, matching
// the approved prototype (`euro()` at sell-tender-terminal.html:507).

/** Format integer cents as an es-ES euro string, e.g. 1850 → "18,50 €". */
export function euro(cents: number): string {
  return (
    (cents / 100).toLocaleString("es-ES", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }) + " €"
  );
}

/**
 * Split an inclusive gross into its taxable base and VAT, for a given integer
 * percent rate. Prices are stored tax-inclusive, so the base is backed out:
 * `base = round(gross / (1 + rate/100))`, `vat = gross - base`. Keeps the
 * receipt's base + VAT rows reconciling exactly to the total.
 */
export function splitTax(grossCents: number, ratePct: number): {
  baseCents: number;
  vatCents: number;
} {
  const baseCents = Math.round(grossCents / (1 + ratePct / 100));
  return { baseCents, vatCents: grossCents - baseCents };
}
