// Seed `pos_terminals` — the selling devices. The Sala proto sells from
// "Terminal B1"; add a barra handheld so the routing/config screens have more
// than one row. `series_prefix` + `next_number` are the local ticket counter.
import type { Terminal, TerminalFields } from "../../../generated/terminals/types";
import { seedRecord } from "./seed-record";

// Typed factory so `kind` keeps its literal-union type (not widened to string).
const term = (id: string, fields: TerminalFields): Terminal =>
  seedRecord("pos_terminals", id, fields);

export const seedTerminals: Terminal[] = [
  term("term_caja1", {
    name: "Caja 1",
    series_prefix: "B1",
    next_number: 1,
    printer_id: "prn_caja",
    kind: "till",
  }),
  term("term_barra", {
    name: "Barra",
    series_prefix: "BA",
    next_number: 1,
    printer_id: "prn_barra",
    kind: "handheld",
  }),
];
