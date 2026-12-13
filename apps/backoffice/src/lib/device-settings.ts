// Form schemas for the Dispositivos settings sections (wayfinder #34 Option C:
// settings-native card+drawer CRUD, not the embedded master/detail CrudScreen).
// All three entities are flat 3–5-field `auto` records, so one schema-driven
// component (`DeviceCrud.vue`) renders every one of them — this file just
// describes each entity's fields, its one-line row summary, and a blank record.
//
// `printer_id` on Terminal and Station is a live FK into Impresoras: those fields
// carry no static `options`; DeviceCrud fills them from the printers list passed
// as `fkOptions` (so Impresoras must load first — see Settings.vue).

export type DeviceOption = { value: string; label: string };

export interface DeviceField {
  key: string;
  label: string;
  description?: string;
  type: "text" | "number" | "select";
  /** Static choices for a select (enums). FK selects omit this → filled at runtime. */
  options?: DeviceOption[];
  placeholder?: string;
  /** Empty string is coerced to null on save (e.g. a USB printer has no address). */
  optional?: boolean;
  min?: number;
}

export interface DeviceConfig {
  addLabel: string;
  editLabel: string;
  emptyText: string;
  icon: string;
  fields: DeviceField[];
  blank: () => Record<string, unknown>;
  /** One-line row summary. `label(key, value)` resolves a field value to its
   *  display label (enum label or FK name). */
  summary: (rec: Record<string, unknown>, label: (key: string, value: unknown) => string) => string;
}

// ── Enum choices (Spanish labels for the literal-union values) ──
const KIND: DeviceOption[] = [
  { value: "till", label: "Caja fija" },
  { value: "handheld", label: "Comandera" },
];
const TRANSPORT: DeviceOption[] = [
  { value: "network", label: "Red (IP)" },
  { value: "usb", label: "USB" },
];
const ROLE: DeviceOption[] = [
  { value: "ticket", label: "Tique (caja)" },
  { value: "kitchen", label: "Cocina" },
  { value: "bar", label: "Barra" },
];

const parts = (...xs: unknown[]) => xs.filter(Boolean).join(" · ");

export const printerConfig: DeviceConfig = {
  addLabel: "Añadir impresora",
  editLabel: "Editar impresora",
  emptyText: "Aún no hay impresoras configuradas.",
  icon: "i-lucide-printer",
  fields: [
    { key: "name", label: "Nombre", type: "text", placeholder: "Cocina, Barra, Caja…" },
    { key: "role", label: "Uso", type: "select", options: ROLE, description: "Qué imprime esta impresora" },
    { key: "transport", label: "Conexión", type: "select", options: TRANSPORT },
    { key: "address", label: "Dirección", type: "text", placeholder: "192.168.1.50", optional: true, description: "IP de red; vacío si es USB" },
  ],
  blank: () => ({ name: "", role: "ticket", transport: "network", address: "" }),
  summary: (r, l) => parts(l("role", r.role), l("transport", r.transport), r.address),
};

export const terminalConfig: DeviceConfig = {
  addLabel: "Añadir terminal",
  editLabel: "Editar terminal",
  emptyText: "Aún no hay terminales configuradas.",
  icon: "i-lucide-monitor",
  fields: [
    { key: "name", label: "Nombre", type: "text", placeholder: "Caja 1, Barra…" },
    { key: "kind", label: "Tipo", type: "select", options: KIND },
    { key: "printer_id", label: "Impresora de tiques", type: "select", description: "Dónde imprime el tique de venta" },
    { key: "series_prefix", label: "Prefijo de serie", type: "text", placeholder: "T", description: "Su propio contador de tiques" },
    { key: "next_number", label: "Próximo número", type: "number", min: 1 },
  ],
  blank: () => ({ name: "", kind: "till", printer_id: "", series_prefix: "T", next_number: 1 }),
  summary: (r, l) => parts(l("kind", r.kind), r.series_prefix ? `serie ${r.series_prefix}` : "", l("printer_id", r.printer_id)),
};

export const stationConfig: DeviceConfig = {
  addLabel: "Añadir estación",
  editLabel: "Editar estación",
  emptyText: "Aún no hay estaciones configuradas.",
  icon: "i-lucide-flame",
  fields: [
    { key: "name", label: "Nombre", type: "text", placeholder: "Cocina caliente, Postres…" },
    { key: "printer_id", label: "Impresora", type: "select", description: "Dónde salen sus comandas" },
    { key: "copies", label: "Copias", type: "number", min: 1, description: "Comandas impresas por pedido" },
  ],
  blank: () => ({ name: "", printer_id: "", copies: 1 }),
  summary: (r, l) => parts(l("printer_id", r.printer_id), `${r.copies} copia${r.copies === 1 ? "" : "s"}`),
};
