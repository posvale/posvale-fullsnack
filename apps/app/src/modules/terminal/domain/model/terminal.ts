// Per-terminal configuration (FrontRest-adoption ticket 07). The terminal owns
// its selling mode alongside its document-series/station config — the backoffice
// defines it, the POS reads it to pick its home screen and which selling doors to
// show. Framework-free.

/**
 * How a terminal sells (ticket 07 §2):
 *  - `table-service` → boots to Sala, no direct-sale door (today's behaviour);
 *  - `counter` → boots straight into /venta, no Sala;
 *  - `both` → boots to Sala with a persistent "Venta directa" action.
 * The data-driven sell-screen designer stays the modern answer to FrontRest's 4
 * hardcoded business-type profiles — this decides *default flows*, not profiles.
 */
export type SellingMode = "table-service" | "counter" | "both";

/** A terminal's config as the POS reads it. */
export interface TerminalConfig {
  id: string;
  name: string;
  sellingMode: SellingMode;
}

/** Whether this terminal offers a direct-sale (/venta) door. */
export function offersDirectSale(mode: SellingMode): boolean {
  return mode === "counter" || mode === "both";
}

/** Whether this terminal offers the Sala (table-service) flow. */
export function offersTableService(mode: SellingMode): boolean {
  return mode === "table-service" || mode === "both";
}

/** The route name a terminal boots into given its selling mode. */
export function homeRoute(mode: SellingMode): "sala" | "venta" {
  return mode === "counter" ? "venta" : "sala";
}
