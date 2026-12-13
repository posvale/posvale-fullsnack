// The seeded flows — both on-ramps share the ONE `flows` store (ticket 04). Seeds
// are authored as plain objects and validated through `flowSchema` at the repo
// boundary (see flow-store), so a malformed seed fails loudly at load.
//
//   • flow_almacen    — the exemplar (kind:'agent'): trigger(schedule) →
//     capability(almacen.leerStock, read) → bucle(per supplier) →
//     capability(almacen.proponerCompras, write) → salida(proponer).
//   • flow_describelo — a descríbelo-style 3-node agent: trigger → 🤖 → salida.
import type { Flow } from "../../../domain/model/flow";

const OWNER = "Alex Roca";

/** The exemplar Almacén flow — one PO proposal per low-stock supplier. */
export function seedAlmacenFlow(): Flow {
  return {
    id: "flow_almacen",
    name: "Compras · reponer bajo mínimos",
    description:
      "Cada mañana revisa el stock, agrupa lo que falta por proveedor y propone un pedido de compra por cada uno.",
    kind: "agent",
    enabled: true,
    owner: OWNER,
    nodes: [
      {
        id: "n_trigger",
        type: "trigger",
        x: 80,
        y: 200,
        source: "schedule",
        schedule: { cadence: "daily", at: "06:00" },
        limits: { max_cost_cents: 50000, timeout_seconds: 120, max_iterations: 10 },
      },
      {
        id: "n_read",
        type: "capability",
        x: 320,
        y: 200,
        bundleRef: "almacen.leerStock",
        access: "read",
      },
      { id: "n_loop", type: "bucle", x: 560, y: 200, groupBy: "supplier_id" },
      {
        id: "n_write",
        type: "capability",
        x: 800,
        y: 200,
        bundleRef: "almacen.proponerCompras",
        access: "write",
      },
      { id: "n_salida", type: "salida", x: 1040, y: 200, emit: "proposal" },
    ],
    edges: [
      { from: "n_trigger", fromPort: "out", to: "n_read", toPort: "in" },
      { from: "n_read", fromPort: "out", to: "n_loop", toPort: "in" },
      { from: "n_loop", fromPort: "out", to: "n_write", toPort: "in" },
      { from: "n_write", fromPort: "out", to: "n_salida", toPort: "in" },
    ],
  };
}

/** A descríbelo-style 3-node agent flow — the free-reasoning 🤖 on-ramp. */
export function seedDescribeloFlow(): Flow {
  return {
    id: "flow_describelo",
    name: "Compras · asistente libre",
    description:
      "Un agente 🤖 que revisa el almacén y propone lo que crea necesario, con criterio propio.",
    kind: "agent",
    enabled: false,
    owner: OWNER,
    nodes: [
      {
        id: "n_t",
        type: "trigger",
        x: 80,
        y: 160,
        source: "schedule",
        schedule: { cadence: "weekly", at: "07:00" },
        limits: { max_cost_cents: 30000, timeout_seconds: 90, max_iterations: 8 },
      },
      {
        id: "n_ia",
        type: "ia",
        x: 340,
        y: 160,
        prompt:
          "Revisa el almacén. Si hay insumos bajo mínimos, propón los pedidos de compra que consideres, agrupando por proveedor. No confirmes nada: deja propuestas para revisar.",
        grantedBundleRefs: ["almacen.leerStock", "almacen.proponerCompras"],
      },
      { id: "n_out", type: "salida", x: 600, y: 160, emit: "proposal" },
    ],
    edges: [
      { from: "n_t", fromPort: "out", to: "n_ia", toPort: "in" },
      { from: "n_ia", fromPort: "out", to: "n_out", toPort: "in" },
    ],
  };
}

/** The plain-object seeds handed to the store (validated at the boundary). */
export function seedFlows(): Flow[] {
  return [seedAlmacenFlow(), seedDescribeloFlow()];
}
