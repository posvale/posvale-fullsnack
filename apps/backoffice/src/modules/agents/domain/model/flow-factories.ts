// Fresh-flow factories for the two on-ramps (ticket 01/08). `constrúyelo` starts
// from a bare trigger the author wires on the canvas; `descríbelo` mints an
// ordinary 3-node `kind:'agent'` flow (trigger → 🤖 → salida) — the SAME record,
// a richer view (the NL-generation step itself stays fog). Node ids are unique
// within the flow (the store mints the flow id). Pure; framework-free.
import type { FlowInput } from "../repositories/flow-repository";
import type { Node, NodeType } from "./flow";

const defaultTrigger = () => ({
  id: "n_trigger",
  type: "trigger" as const,
  x: 80,
  y: 180,
  source: "schedule" as const,
  schedule: { cadence: "daily" as const, at: "06:00" },
  limits: { max_cost_cents: 30000, timeout_seconds: 90, max_iterations: 8 },
});

/** A bare agent flow — just a trigger; the author builds the rest on the canvas. */
export function emptyAgentFlow(name: string, owner: string): FlowInput {
  return {
    name,
    description: "Nuevo agente.",
    kind: "agent",
    enabled: false,
    owner,
    nodes: [defaultTrigger()],
    edges: [],
  };
}

/** A descríbelo-style 3-node agent: trigger → 🤖 → salida (a normal Flow). */
export function describeloAgentFlow(
  name: string,
  owner: string,
  prompt: string,
): FlowInput {
  return {
    name,
    description: "Agente descrito en lenguaje natural.",
    kind: "agent",
    enabled: false,
    owner,
    nodes: [
      defaultTrigger(),
      {
        id: "n_ia",
        type: "ia",
        x: 340,
        y: 180,
        prompt,
        grantedBundleRefs: ["almacen.leerStock", "almacen.proponerCompras"],
      },
      { id: "n_salida", type: "salida", x: 600, y: 180, emit: "proposal" },
    ],
    edges: [
      { from: "n_trigger", fromPort: "out", to: "n_ia", toPort: "in" },
      { from: "n_ia", fromPort: "out", to: "n_salida", toPort: "in" },
    ],
  };
}

/** A blank node of a given type with sensible defaults (the canvas's "add"). The
 *  id is minted by the caller (infra); this stays pure. Capability nodes default
 *  to a read with no bundle — the palette sets the bundle. */
export function blankNode(type: NodeType, id: string, x: number, y: number): Node {
  const base = { id, x, y };
  switch (type) {
    case "trigger":
      return {
        ...base,
        type,
        source: "schedule",
        schedule: { cadence: "daily", at: "06:00" },
        limits: { max_cost_cents: 30000, timeout_seconds: 90, max_iterations: 8 },
      };
    case "filtro":
      return { ...base, type, predicate: { field: "", op: "eq", value: "" } };
    case "condicion":
      return {
        ...base,
        type,
        cases: [{ port: "case_1", label: "Caso 1", predicate: { field: "", op: "eq", value: "" } }],
      };
    case "bucle":
      return { ...base, type };
    case "ia":
      return { ...base, type, prompt: "", grantedBundleRefs: [] };
    case "salida":
      return { ...base, type, emit: "proposal" };
    case "subflow":
      return { ...base, type, flowRef: "" };
    case "capability":
      return { ...base, type, bundleRef: "", access: "read" };
    case "input":
      return { ...base, type, inputKind: "records" };
    case "output":
      return { ...base, type, outputKind: "none" };
  }
}

