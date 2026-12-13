// Seed `pos_stations` — the five prep stations from the products proto (STATIONS),
// each routed to a seeded printer. Kitchen stations print in the cocina; the bar
// prints at the barra.
import type { Station } from "../../../generated/stations/types";
import { seedRecord } from "./seed-record";

export const seedStations: Station[] = [
  seedRecord("pos_stations", "s_caliente", { name: "Cocina caliente", printer_id: "prn_cocina", copies: 1 }),
  seedRecord("pos_stations", "s_fria", { name: "Cocina fría", printer_id: "prn_cocina", copies: 1 }),
  seedRecord("pos_stations", "s_plancha", { name: "Plancha", printer_id: "prn_cocina", copies: 1 }),
  seedRecord("pos_stations", "s_pase", { name: "Pase / Postres", printer_id: "prn_cocina", copies: 1 }),
  seedRecord("pos_stations", "s_barra", { name: "Barra", printer_id: "prn_barra", copies: 1 }),
];
