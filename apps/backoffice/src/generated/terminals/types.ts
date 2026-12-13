// MOCK STAND-IN — generated-shape types for the flat `pos_terminals` CRUD module
// (the `auto` Terminales screen). See generated/categories/types.ts.

/** A fixed till vs. a handheld ordering device. */
export const TERMINAL_KINDS = ["till", "handheld"] as const;
export type TerminalKind = (typeof TERMINAL_KINDS)[number];

/**
 * The `pos_terminals` selling device. `series_prefix` + `next_number` are the
 * per-terminal local ticket counter (the frontoffice increments it on tender).
 */
export interface TerminalFields {
  name: string;
  series_prefix: string;
  next_number: number;
  printer_id: string;
  kind: TerminalKind;
}

export interface Terminal extends TerminalFields {
  id: string;
  created: string;
  updated: string;
  collectionId: string;
  collectionName: "pos_terminals";
}

export type TerminalCreate = TerminalFields;
export type TerminalUpdate = Partial<TerminalFields>;
