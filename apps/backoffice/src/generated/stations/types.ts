// MOCK STAND-IN — generated-shape types for the flat `pos_stations` CRUD module
// (the `auto` Estaciones screen). See generated/categories/types.ts for why this
// is hand-written for now.

/** The `pos_stations` prep station — routes a product's comanda to a printer. */
export interface StationFields {
  name: string;
  printer_id: string;
  copies: number;
}

export interface Station extends StationFields {
  id: string;
  created: string;
  updated: string;
  collectionId: string;
  collectionName: "pos_stations";
}

export type StationCreate = StationFields;
export type StationUpdate = Partial<StationFields>;
