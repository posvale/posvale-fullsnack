import type { TerminalConfig } from "../../../domain/model/terminal";

/**
 * The seeded terminal for UI-first mode — "Barra 1", selling mode `both` so the
 * POS boots to Sala with a persistent "Venta directa" door, exercising every
 * ticket-07 flow (table service + direct sale + held sales).
 */
export const seedTerminal: TerminalConfig = {
  id: "t_barra1",
  name: "Barra 1",
  sellingMode: "both",
};
