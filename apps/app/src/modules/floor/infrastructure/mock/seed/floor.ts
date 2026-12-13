// The floor seed — the proto's 3 zones and 21 tables with absolute geometry,
// transcribed 1:1 from floor-plan-sala.html:365–404. Occupied/bill tables carry
// the `seed` lines the session expands into a running order on load (the product
// ids resolve against the catalog seed). This is the stand-in for the backend's
// published floor plan; the future `PbFloorRepository` returns the same shapes.
import type { Table, Zone } from "../../../domain/model/floor";

export const seedZones: Zone[] = [
  { id: "baja", name: "Planta baja" },
  { id: "terraza", name: "Terraza" },
  { id: "barra", name: "Barra" },
];

export const seedTables: Table[] = [
  // Planta baja
  { code: "M1", zone: "baja", seats: 2, shape: "square", x: 30, y: 46, w: 84, h: 84, state: "free" },
  { code: "M2", zone: "baja", seats: 2, shape: "square", x: 140, y: 46, w: 84, h: 84, state: "occupied", since: "45 min", seed: [{ id: "croquetas", q: 2 }, { id: "pulpo", q: 1 }, { id: "vino", q: 2 }] },
  { code: "M5", zone: "baja", seats: 6, shape: "rect", x: 300, y: 46, w: 150, h: 84, state: "bill", since: "1 h 10", seed: [{ id: "solomillo", q: 1 }, { id: "merluza", q: 1 }, { id: "ensalada", q: 1 }, { id: "vino", q: 2 }, { id: "tarta", q: 2 }] },
  { code: "M7", zone: "baja", seats: 3, shape: "circle", x: 610, y: 40, w: 90, h: 90, state: "free" },
  { code: "M3", zone: "baja", seats: 4, shape: "rect", x: 30, y: 166, w: 120, h: 84, state: "free" },
  { code: "M4", zone: "baja", seats: 4, shape: "circle", x: 200, y: 162, w: 92, h: 92, state: "occupied", since: "20 min", seed: [{ id: "entrecot", q: 2 }, { id: "gambas", q: 1 }, { id: "agua", q: 2 }, { id: "vino", q: 2 }] },
  { code: "M6", zone: "baja", seats: 8, shape: "rect", x: 340, y: 166, w: 180, h: 84, state: "occupied", merged: true, since: "1 h 25", seed: [{ id: "croquetas", q: 3 }, { id: "gambas", q: 2 }, { id: "entrecot", q: 4 }, { id: "vino", q: 6 }, { id: "agua", q: 3 }] },
  { code: "M8", zone: "baja", seats: 2, shape: "square", x: 616, y: 166, w: 84, h: 84, state: "occupied", since: "8 min", seed: [{ id: "cana", q: 3 }, { id: "padron", q: 2 }] },
  { code: "M9", zone: "baja", seats: 2, shape: "square", x: 30, y: 286, w: 84, h: 84, state: "free" },
  { code: "M10", zone: "baja", seats: 3, shape: "circle", x: 160, y: 282, w: 90, h: 90, state: "free" },
  { code: "M11", zone: "baja", seats: 4, shape: "rect", x: 300, y: 286, w: 120, h: 84, state: "free" },
  // Terraza
  { code: "T1", zone: "terraza", seats: 2, shape: "circle", x: 30, y: 46, w: 92, h: 92, state: "free" },
  { code: "T2", zone: "terraza", seats: 4, shape: "circle", x: 170, y: 46, w: 92, h: 92, state: "occupied", since: "35 min", seed: [{ id: "vermut", q: 2 }, { id: "boquerones", q: 1 }, { id: "gambas", q: 1 }] },
  { code: "T3", zone: "terraza", seats: 2, shape: "circle", x: 310, y: 46, w: 92, h: 92, state: "free" },
  { code: "T4", zone: "terraza", seats: 4, shape: "circle", x: 30, y: 166, w: 92, h: 92, state: "bill", since: "55 min", seed: [{ id: "ensalada", q: 2 }, { id: "merluza", q: 2 }, { id: "vino", q: 3 }, { id: "cafe", q: 2 }] },
  { code: "T5", zone: "terraza", seats: 2, shape: "circle", x: 170, y: 166, w: 92, h: 92, state: "free" },
  { code: "T6", zone: "terraza", seats: 6, shape: "rect", x: 310, y: 166, w: 150, h: 92, state: "free" },
  // Barra
  { code: "B1", zone: "barra", seats: 1, shape: "square", x: 30, y: 60, w: 68, h: 68, state: "occupied", since: "12 min", seed: [{ id: "cana", q: 1 }, { id: "tortilla", q: 1 }] },
  { code: "B2", zone: "barra", seats: 1, shape: "square", x: 118, y: 60, w: 68, h: 68, state: "free" },
  { code: "B3", zone: "barra", seats: 1, shape: "square", x: 206, y: 60, w: 68, h: 68, state: "free" },
  { code: "B4", zone: "barra", seats: 1, shape: "square", x: 294, y: 60, w: 68, h: 68, state: "occupied", since: "3 min", seed: [{ id: "cafe", q: 2 }] },
];
