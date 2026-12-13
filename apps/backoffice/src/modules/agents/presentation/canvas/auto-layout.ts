// Auto-layout for the flow canvas: a layered *tidy-tree* arrangement. The flow
// model keeps every node to at most one inbound edge (the VM rejects joins), so
// the graph is effectively a tree rooted at the trigger — we exploit that to
// center each parent over the span of its children and to order a condición's
// branches in the same order as its ports, which reads far cleaner than a plain
// "stack by insertion order" layering. Depth (the layer axis) is still the
// longest path from a root, so any stray DAG edge still lands a node right of all
// its predecessors. Framework-free and deterministic → the control just applies
// the result and fits the view. Grid-aligned (multiples of 10) to match the 20px
// snap grid.
import { DEFAULT_PORT, OUT_PORT, type Flow, type Node } from "../../domain/model/flow";

export type LayoutDirection = "horizontal" | "vertical";

// Spacing per direction: `main` separates successive layers (along the flow),
// `cross` separates siblings. Vertical mode needs more main-axis room because a
// node is taller than it is when read top-to-bottom (condición port rows).
const GAPS: Record<LayoutDirection, { main: number; cross: number }> = {
  horizontal: { main: 240, cross: 120 },
  vertical: { main: 160, cross: 220 },
};
const X0 = 80;
const Y0 = 80;

export type Positions = Record<string, { x: number; y: number }>;

/** The output ports of a node in visual (top-to-bottom) order — a condición fans
 *  out its cases then the implicit default; every other node has the single
 *  `out`. Used to order successors so branches don't cross. */
function portOrder(node: Node): string[] {
  return node.type === "condicion" ? [...node.cases.map((c) => c.port), DEFAULT_PORT] : [OUT_PORT];
}

/** Compute a tidy position for every node, laid out along `direction`. Cyclic or
 *  unreachable nodes (shouldn't occur — the model keeps a single-trigger tree)
 *  are appended in their own layer-0 rows so nothing is lost. */
export function layoutFlow(
  flow: Pick<Flow, "nodes" | "edges">,
  direction: LayoutDirection = "horizontal",
): Positions {
  const ids = flow.nodes.map((n) => n.id);
  const present = new Set(ids);

  // Collect each node's out-edges (target + source port + original index), then
  // order them by the source port's visual rank so a condición's branches read
  // top-to-bottom in port order — first case, next case…, default last. Ties keep
  // the original edge order.
  const indeg = new Map<string, number>(ids.map((id) => [id, 0]));
  const outEdges = new Map<string, { to: string; port: string; i: number }[]>(ids.map((id) => [id, []]));
  flow.edges.forEach((e, i) => {
    if (!present.has(e.from) || !present.has(e.to)) return;
    outEdges.get(e.from)!.push({ to: e.to, port: e.fromPort, i });
    indeg.set(e.to, indeg.get(e.to)! + 1);
  });
  const succ = new Map<string, string[]>(ids.map((id) => [id, []]));
  for (const n of flow.nodes) {
    const rank = new Map(portOrder(n).map((p, i) => [p, i]));
    const list = outEdges
      .get(n.id)!
      .slice()
      .sort((a, b) => (rank.get(a.port) ?? 99) - (rank.get(b.port) ?? 99) || a.i - b.i);
    succ.set(
      n.id,
      list.map((o) => o.to),
    );
  }

  // Layer (depth) = longest path from a root, via a Kahn topological order.
  const depth = new Map<string, number>(ids.map((id) => [id, 0]));
  const remaining = new Map(indeg);
  const queue = ids.filter((id) => remaining.get(id) === 0);
  while (queue.length) {
    const u = queue.shift()!;
    for (const v of succ.get(u)!) {
      depth.set(v, Math.max(depth.get(v)!, depth.get(u)! + 1));
      remaining.set(v, remaining.get(v)! - 1);
      if (remaining.get(v) === 0) queue.push(v);
    }
  }

  // Cross-axis: a tidy DFS from each root. Leaves take successive slots; a parent
  // sits at the midpoint of its children's span → centered over its branches.
  const cross = new Map<string, number>();
  const visited = new Set<string>();
  let nextSlot = 0;
  function place(id: string): number {
    if (visited.has(id)) return cross.get(id) ?? 0;
    visited.add(id);
    const kids = succ.get(id)!.filter((k) => !visited.has(k));
    let c: number;
    if (!kids.length) {
      c = nextSlot++;
    } else {
      const cs = kids.map(place);
      c = (cs[0]! + cs[cs.length - 1]!) / 2;
    }
    cross.set(id, c);
    return c;
  }
  // Roots first (in node order), then any node a cycle left unreached.
  for (const id of ids) if (indeg.get(id) === 0) place(id);
  for (const id of ids) if (!visited.has(id)) place(id);

  // Map (layer, cross) → (x, y). Horizontal flows left→right (layer is x); vertical
  // flows top→bottom (layer is y). The cross axis is the perpendicular one.
  const { main, cross: crossGap } = GAPS[direction];
  const pos: Positions = {};
  for (const id of ids) {
    const along = X0 + depth.get(id)! * main;
    const aside = Y0 + cross.get(id)! * crossGap;
    pos[id] = direction === "horizontal" ? { x: along, y: aside } : { x: aside, y: along };
  }
  return pos;
}
