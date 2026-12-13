// The pure compiler (ticket 04 §5, node model 09): compile(flow, registry) →
// Runnable | CompileError. Built for real. It (1) validates the one-root-fixed-by-
// `kind` invariant (all other graph validation is fog); (2) resolves every
// capability/🤖 ref against the registry — unknown key, or a WRITE node on a
// non-proactiveWrite bundle, is a compile-time error; a 🤖 node's granted bundles
// resolve to the UNION of their actions deduped by name, nothing outside (07's
// confinement); (3) topologically orders the reachable DAG from the root
// respecting `fromPort`. Pure + sync (Result, never throws); no Vue/SDK.
import { err, ok, type Result } from "neverthrow";
import type { Action } from "../../copilot/domain/action";
import type { AgentContext } from "./agent-context";
import {
  OUT_PORT,
  type Edge,
  type Flow,
  type Node,
} from "./model/flow";
import {
  capabilityByKey,
  type CapabilityEntry,
} from "./registry/capability-registry";

/** A compile-time validation failure, optionally anchored to a node. */
export interface CompileError {
  kind: "validation";
  message: string;
  nodeId?: string;
}

/** The resolved, ordered graph the interpreter walks. */
export interface Runnable {
  flow: Flow;
  rootId: string;
  nodesById: Map<string, Node>;
  /** Outgoing edges per node id (empty for `salida`). */
  outEdges: Map<string, Edge[]>;
  /** Reachable node ids in topological order from the root. */
  order: string[];
  /** capability node id → its resolved bundle. */
  bundleFor: Map<string, CapabilityEntry>;
  /** 🤖 node id → its confined tool union (deduped by action name). */
  toolsFor: Map<string, Action<AgentContext>[]>;
}

/** The single node type that roots a flow, fixed by `kind` (04 §2). */
function rootType(flow: Flow): Node["type"] {
  return flow.kind === "agent" ? "trigger" : "input";
}

function fail(message: string, nodeId?: string): Result<never, CompileError> {
  return err({ kind: "validation", message, nodeId });
}

export function compile(flow: Flow): Result<Runnable, CompileError> {
  const nodesById = new Map(flow.nodes.map((n) => [n.id, n]));

  // (1) one-root-fixed-by-kind.
  const rootWanted = rootType(flow);
  const roots = flow.nodes.filter((n) => n.type === rootWanted);
  const root = roots[0];
  if (roots.length !== 1 || !root) {
    return fail(
      `Un flujo «${flow.kind}» necesita exactamente un nodo raíz «${rootWanted}» (hay ${roots.length}).`,
    );
  }
  const rootId = root.id;

  // (2) resolve refs.
  const bundleFor = new Map<string, CapabilityEntry>();
  const toolsFor = new Map<string, Action<AgentContext>[]>();
  for (const node of flow.nodes) {
    if (node.type === "capability") {
      const entry = capabilityByKey(node.bundleRef);
      if (!entry) return fail(`Capacidad desconocida «${node.bundleRef}».`, node.id);
      if (node.access === "write" && !entry.proactiveWrite) {
        return fail(
          `«${entry.label}» no puede escribir de forma proactiva (contiene una escritura automática sin confirmación).`,
          node.id,
        );
      }
      bundleFor.set(node.id, entry);
    } else if (node.type === "ia") {
      const tools: Action<AgentContext>[] = [];
      const seen = new Set<string>();
      for (const ref of node.grantedBundleRefs) {
        const entry = capabilityByKey(ref);
        if (!entry) return fail(`Capacidad desconocida «${ref}».`, node.id);
        for (const action of entry.actions) {
          if (!seen.has(action.name)) {
            seen.add(action.name);
            tools.push(action);
          }
        }
      }
      toolsFor.set(node.id, tools);
    }
  }

  // (3) topological order over the reachable DAG from the root, honouring ports.
  const outEdges = new Map<string, Edge[]>();
  for (const node of flow.nodes) outEdges.set(node.id, []);
  for (const edge of flow.edges) {
    const bucket = outEdges.get(edge.from);
    if (!bucket) return fail(`Arista desde un nodo inexistente «${edge.from}».`);
    if (!nodesById.has(edge.to)) return fail(`Arista hacia un nodo inexistente «${edge.to}».`);
    bucket.push(edge);
  }

  const order: string[] = [];
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const visit = (id: string): Result<null, CompileError> => {
    if (visited.has(id)) return ok(null);
    if (visiting.has(id)) return fail(`Ciclo detectado en «${id}».`, id);
    visiting.add(id);
    for (const edge of outEdges.get(id) ?? []) {
      const r = visit(edge.to);
      if (r.isErr()) return r;
    }
    visiting.delete(id);
    visited.add(id);
    order.unshift(id);
    return ok(null);
  };
  const walked = visit(rootId);
  if (walked.isErr()) return err(walked.error);

  return ok({ flow, rootId, nodesById, outEdges, order, bundleFor, toolsFor });
}

/** The single output port a node emits from for a given selected port name; a
 *  non-condición node always emits on `out`. Exposed for the interpreter. */
export function isDefaultOutPort(port: string): boolean {
  return port === OUT_PORT;
}
