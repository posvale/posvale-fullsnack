// Seed `pos_printers` — derived from the floor-designer proto's PRINTERS routing
// targets (cocina, barra, caja). The proto's "auto" is not a printer but a
// route-by-product default, so it is not a row here (tables store it as a null
// default_printer_id instead).
import type { Printer, PrinterFields } from "../../../generated/printers/types";
import { seedRecord } from "./seed-record";

// Typed factory so each object literal is contextually a PrinterFields — keeps
// the `transport`/`role` select values as their literal-union types, not string.
const prn = (id: string, fields: PrinterFields): Printer =>
  seedRecord("pos_printers", id, fields);

export const seedPrinters: Printer[] = [
  prn("prn_cocina", {
    name: "Cocina",
    transport: "network",
    address: "192.168.1.50",
    role: "kitchen",
  }),
  prn("prn_barra", {
    name: "Barra",
    transport: "network",
    address: "192.168.1.51",
    role: "bar",
  }),
  prn("prn_caja", {
    name: "Caja / Tique",
    transport: "usb",
    address: null,
    role: "ticket",
  }),
];
