// MOCK STAND-IN — generated-shape types for the flat `pos_printers` CRUD module
// (the `auto` Impresoras screen). See generated/categories/types.ts.

/** How a printer is reached. */
export const PRINTER_TRANSPORTS = ["network", "usb"] as const;
export type PrinterTransport = (typeof PRINTER_TRANSPORTS)[number];

/** What a printer is used for (ticket at the till, comandas in kitchen/bar). */
export const PRINTER_ROLES = ["ticket", "kitchen", "bar"] as const;
export type PrinterRole = (typeof PRINTER_ROLES)[number];

/** The `pos_printers` ESC/POS unit — a network address or a local USB device. */
export interface PrinterFields {
  name: string;
  transport: PrinterTransport;
  address: string | null;
  role: PrinterRole;
}

export interface Printer extends PrinterFields {
  id: string;
  created: string;
  updated: string;
  collectionId: string;
  collectionName: "pos_printers";
}

export type PrinterCreate = PrinterFields;
export type PrinterUpdate = Partial<PrinterFields>;
