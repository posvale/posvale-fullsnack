import type { CashSession } from "../../../domain/model/cash-session";

/**
 * A seeded open cash session for UI-first mode — terminal "Barra 1" opened by Ana
 * this business day with the €100 standard float, so the POS boots with a drawer
 * ready to sell into and a Z to cut.
 */
export const seedCashSessions: CashSession[] = [
  {
    id: "cs_barra1_open",
    terminalId: "t_barra1",
    venueId: "v_lluna",
    openedBy: "op_ana",
    businessDay: "2026-07-28",
    openingFloatCents: 10000,
    openedAt: "2026-07-28T09:00:00.000Z",
    status: "open",
  },
];
