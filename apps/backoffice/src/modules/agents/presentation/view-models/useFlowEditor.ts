// The flow-canvas editor ViewModel (tickets 08/04). It holds a working copy of the
// flow (a reactive deep clone from `getFlow`), MUTATES it in place as the author
// edits, and persists the WHOLE graph via `saveFlow` (schema-/screen-designer
// discipline). "Run now" drives `compile` + `interpret` against the mock. Every
// write routes through the repository; the swap to a real backend stays a one-line
// change at di/container.ts.
import { computed, ref } from "vue";
import { flowRepository } from "../../../../di/container";
import { generateId } from "../../../../infrastructure/mock/ids";
import { blankNode } from "../../domain/model/flow-factories";
import {
  IN_PORT,
  OUT_PORT,
  edgeKey,
  type Edge,
  type Flow,
  type FlowLayout,
  type Node,
  type NodeType,
} from "../../domain/model/flow";
import { runFlow } from "../../application/run-flow";
import type { InterpretResult } from "../../application/interpret";

export type FlowEditorVm = ReturnType<typeof useFlowEditor>;

export function useFlowEditor() {
  const flow = ref<Flow | null>(null);
  const selectedId = ref<string | null>(null);
  /** Every node in the canvas selection (marquee / shift-click); drives the header
   *  align controls. `selectedId` mirrors it only when exactly one is selected. */
  const selectedIds = ref<string[]>([]);
  const loading = ref(true);
  const error = ref<string | null>(null);

  // ---- undo/redo history ----
  // Deep-cloned Flow snapshots. `snapshot()` runs at the START of every discrete
  // edit (deduped against the top), so undo restores the pre-edit graph. `rev`
  // bumps on undo/redo so the canvas force-rebuilds even for position-only changes.
  const past = ref<Flow[]>([]);
  const future = ref<Flow[]>([]);
  const rev = ref(0);
  const clipboard = ref<{ nodes: Node[]; edges: Edge[] } | null>(null);
  const HISTORY_LIMIT = 60;
  const DUP_OFFSET = 40; // paste/duplicate nudge (2 grid cells)

  // Flows are pure JSON data (no Dates/functions), so a JSON round-trip is a safe,
  // proxy-agnostic deep clone — structuredClone chokes on Vue's reactive proxies.
  const deepClone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
  const cloneFlow = (f: Flow): Flow => deepClone(f);
  const sameFlow = (a: Flow, b: Flow): boolean => JSON.stringify(a) === JSON.stringify(b);

  const canUndo = computed(() => past.value.length > 0);
  const canRedo = computed(() => future.value.length > 0);
  const canPaste = computed(() => clipboard.value !== null);

  /** Record the current graph as an undo point (deduped; clears the redo stack). */
  function snapshot(): void {
    if (!flow.value) return;
    const snap = cloneFlow(flow.value);
    const top = past.value[past.value.length - 1];
    if (top && sameFlow(top, snap)) return;
    past.value.push(snap);
    if (past.value.length > HISTORY_LIMIT) past.value.shift();
    future.value = [];
  }
  function clearSelection(): void {
    selectedId.value = null;
    selectedIds.value = [];
  }
  function undo(): void {
    if (!flow.value || !past.value.length) return;
    future.value.push(cloneFlow(flow.value));
    flow.value = past.value.pop() ?? null;
    clearSelection();
    rev.value++;
    void persist();
  }
  function redo(): void {
    if (!flow.value || !future.value.length) return;
    past.value.push(cloneFlow(flow.value));
    flow.value = future.value.pop() ?? null;
    clearSelection();
    rev.value++;
    void persist();
  }

  // "Run now" state.
  const running = ref(false);
  const lastRun = ref<InterpretResult | null>(null);
  const runError = ref<string | null>(null);

  const selectedNode = computed<Node | null>(
    () => flow.value?.nodes.find((n) => n.id === selectedId.value) ?? null,
  );

  async function load(id: string): Promise<void> {
    loading.value = true;
    error.value = null;
    past.value = [];
    future.value = [];
    (await flowRepository.getFlow(id)).match(
      (f) => {
        flow.value = f;
      },
      (e) => {
        error.value = e.message;
      },
    );
    loading.value = false;
  }

  /** Persist the whole graph (re-validated at the repo boundary). */
  async function persist(): Promise<void> {
    if (!flow.value) return;
    (await flowRepository.saveFlow(flow.value.id, flow.value)).match(
      () => {},
      (e) => {
        error.value = e.message;
      },
    );
  }

  function select(id: string | null): void {
    selectedId.value = id;
  }

  /** Mirror the canvas selection: `selectedIds` drives the header align bar, and
   *  `selectedId` (the inspector) is meaningful only for a single selected node. */
  function setSelection(ids: string[]): void {
    selectedIds.value = ids;
    selectedId.value = ids.length === 1 ? (ids[0] ?? null) : null;
  }

  /** Live drag reposition (local only — call `persist` on drop). */
  function moveNode(id: string, x: number, y: number): void {
    const node = flow.value?.nodes.find((n) => n.id === id);
    if (node) {
      node.x = Math.round(x);
      node.y = Math.round(y);
    }
  }

  /** Apply a batch of new positions (align/distribute, auto-format) and persist.
   *  Snapshots only when a position actually moves, so a no-op leaves no undo step. */
  async function setPositions(map: Record<string, { x: number; y: number }>): Promise<void> {
    if (!flow.value) return;
    const moves = flow.value.nodes
      .map((n) => ({ n, p: map[n.id] }))
      .filter((m): m is { n: Node; p: { x: number; y: number } } => !!m.p)
      .filter(({ n, p }) => n.x !== Math.round(p.x) || n.y !== Math.round(p.y));
    if (!moves.length) return;
    snapshot();
    for (const { n, p } of moves) {
      n.x = Math.round(p.x);
      n.y = Math.round(p.y);
    }
    await persist();
  }

  /** Auto-organize: record the reading direction and the new node positions as a
   *  single undo step. `layout` drives the canvas node handles (left/right vs
   *  top/bottom). A no-op (same layout, no moves) leaves no undo step. */
  async function autoLayout(
    direction: FlowLayout,
    map: Record<string, { x: number; y: number }>,
  ): Promise<void> {
    if (!flow.value) return;
    const moves = flow.value.nodes
      .map((n) => ({ n, p: map[n.id] }))
      .filter((m): m is { n: Node; p: { x: number; y: number } } => !!m.p)
      .filter(({ n, p }) => n.x !== Math.round(p.x) || n.y !== Math.round(p.y));
    if (!moves.length && flow.value.layout === direction) return;
    snapshot();
    flow.value.layout = direction;
    for (const { n, p } of moves) {
      n.x = Math.round(p.x);
      n.y = Math.round(p.y);
    }
    await persist();
  }

  /** Patch a node's fields in place, then persist the graph. */
  async function updateNode(id: string, patch: Partial<Node>): Promise<void> {
    const node = flow.value?.nodes.find((n) => n.id === id);
    if (!node) return;
    snapshot();
    Object.assign(node, patch);
    await persist();
  }

  type AddOpts = {
    bundleRef?: string;
    access?: "read" | "write";
    /** When set, wire an edge source→new node on create (canvas connect-drop). */
    from?: { node: string; port: string };
  };

  /** Create a node at a canvas position, optionally wiring it from a source
   *  handle. The low-level add both the palette and the connect-drop menu use. */
  async function addNodeAt(type: NodeType, x: number, y: number, opts?: AddOpts): Promise<void> {
    if (!flow.value) return;
    snapshot();
    const node = blankNode(type, `n_${generateId()}`, Math.round(x), Math.round(y));
    if (node.type === "capability" && opts?.bundleRef) {
      node.bundleRef = opts.bundleRef;
      node.access = opts.access ?? "read";
    }
    flow.value.nodes.push(node);
    if (opts?.from) {
      flow.value.edges.push({ from: opts.from.node, fromPort: opts.from.port, to: node.id, toPort: IN_PORT });
    }
    selectedId.value = node.id;
    await persist();
  }

  /** Add a node from the palette, auto-wiring it after the selected node. */
  async function addNode(
    type: NodeType,
    opts?: { bundleRef?: string; access?: "read" | "write" },
  ): Promise<void> {
    const anchor = selectedNode.value;
    const x = anchor ? anchor.x + 240 : 320;
    const y = anchor ? anchor.y : 200;
    // Wire from the anchor's default port (a condición wires from its first case).
    const from =
      anchor && anchor.type !== "salida"
        ? {
            node: anchor.id,
            port: anchor.type === "condicion" ? (anchor.cases[0]?.port ?? OUT_PORT) : OUT_PORT,
          }
        : undefined;
    await addNodeAt(type, x, y, { ...opts, from });
  }

  /** Wire an edge by dragging port→port on the canvas (Vue Flow `onConnect`).
   *  Fan-out is allowed (one source port → many targets); rejects only self-loops
   *  and a target that already has an inbound edge — a node keeps a single parent,
   *  which preserves the tree the auto-layout relies on (no join in the first cut). */
  async function connect(from: string, fromPort: string, to: string, toPort: string): Promise<void> {
    if (!flow.value || from === to) return;
    const targetTaken = flow.value.edges.some((e) => e.to === to);
    if (targetTaken) return;
    snapshot();
    flow.value.edges.push({ from, fromPort, to, toPort });
    await persist();
  }

  /** Remove a node and every edge touching it (inspector trash button). */
  async function deleteNode(id: string): Promise<void> {
    await deleteElements([id], []);
  }

  /** Remove the given nodes and edges (keyboard delete of a canvas selection).
   *  Edges are matched by `edgeKey`; any edge touching a removed node also goes. */
  async function deleteElements(nodeIds: string[], edgeKeys: string[]): Promise<void> {
    if (!flow.value || (!nodeIds.length && !edgeKeys.length)) return;
    snapshot();
    const nodeSet = new Set(nodeIds);
    const edgeSet = new Set(edgeKeys);
    flow.value.nodes = flow.value.nodes.filter((n) => !nodeSet.has(n.id));
    flow.value.edges = flow.value.edges.filter(
      (e) => !edgeSet.has(edgeKey(e)) && !nodeSet.has(e.from) && !nodeSet.has(e.to),
    );
    clearSelection();
    await persist();
  }

  /** Clone nodes + their internal edges with fresh ids, offset by (dx,dy). */
  function instantiate(nodes: Node[], edges: Edge[], dx: number, dy: number): string[] {
    if (!flow.value) return [];
    const idMap = new Map<string, string>();
    const clones: Node[] = nodes.map((n) => {
      const nid = `n_${generateId()}`;
      idMap.set(n.id, nid);
      return { ...deepClone(n), id: nid, x: Math.round(n.x + dx), y: Math.round(n.y + dy) };
    });
    const cloneEdges: Edge[] = edges
      .filter((e) => idMap.has(e.from) && idMap.has(e.to))
      .map((e) => ({ ...deepClone(e), from: idMap.get(e.from)!, to: idMap.get(e.to)! }));
    flow.value.nodes.push(...clones);
    flow.value.edges.push(...cloneEdges);
    return clones.map((c) => c.id);
  }

  /** Duplicate the selected nodes (+ edges among them) in place; returns new ids. */
  async function duplicateSelection(ids: string[]): Promise<string[]> {
    if (!flow.value || !ids.length) return [];
    snapshot();
    const set = new Set(ids);
    const nodes = flow.value.nodes.filter((n) => set.has(n.id));
    const edges = flow.value.edges.filter((e) => set.has(e.from) && set.has(e.to));
    const newIds = instantiate(nodes, edges, DUP_OFFSET, DUP_OFFSET);
    await persist();
    return newIds;
  }

  /** Copy the selection to an in-memory clipboard (survives until the next copy). */
  function copySelection(ids: string[]): void {
    if (!flow.value || !ids.length) return;
    const set = new Set(ids);
    clipboard.value = {
      nodes: flow.value.nodes.filter((n) => set.has(n.id)).map((n) => deepClone(n)),
      edges: flow.value.edges.filter((e) => set.has(e.from) && set.has(e.to)).map((e) => deepClone(e)),
    };
  }

  /** Paste the clipboard offset from the originals; returns the new node ids.
   *  Cascades the clipboard so repeated pastes step out instead of stacking. */
  async function paste(): Promise<string[]> {
    if (!flow.value || !clipboard.value) return [];
    snapshot();
    const newIds = instantiate(clipboard.value.nodes, clipboard.value.edges, DUP_OFFSET, DUP_OFFSET);
    clipboard.value = {
      nodes: clipboard.value.nodes.map((n) => ({ ...n, x: n.x + DUP_OFFSET, y: n.y + DUP_OFFSET })),
      edges: clipboard.value.edges,
    };
    await persist();
    return newIds;
  }

  /** Move the selected nodes by (dx,dy) — keyboard nudge. */
  async function nudgeSelection(ids: string[], dx: number, dy: number): Promise<void> {
    if (!flow.value || !ids.length) return;
    snapshot();
    const set = new Set(ids);
    for (const n of flow.value.nodes) {
      if (set.has(n.id)) {
        n.x = Math.round(n.x + dx);
        n.y = Math.round(n.y + dy);
      }
    }
    await persist();
  }

  /** ⚙ Ajustes — the flow wrapper config (name/description/enabled). */
  async function setMeta(patch: Partial<Pick<Flow, "name" | "description" | "enabled">>): Promise<void> {
    if (!flow.value) return;
    snapshot();
    Object.assign(flow.value, patch);
    await persist();
  }

  /** Run the flow now (compile + interpret against the mock). */
  async function runNow(): Promise<void> {
    if (!flow.value) return;
    running.value = true;
    runError.value = null;
    lastRun.value = null;
    const outcome = await runFlow(flow.value.id);
    if (outcome.ok) {
      lastRun.value = outcome.result;
    } else {
      runError.value = outcome.error.message;
    }
    running.value = false;
  }

  return {
    flow,
    selectedId,
    selectedIds,
    selectedNode,
    loading,
    error,
    running,
    lastRun,
    runError,
    rev,
    canUndo,
    canRedo,
    canPaste,
    load,
    persist,
    select,
    setSelection,
    snapshot,
    undo,
    redo,
    moveNode,
    setPositions,
    autoLayout,
    updateNode,
    addNode,
    addNodeAt,
    connect,
    deleteNode,
    deleteElements,
    duplicateSelection,
    copySelection,
    paste,
    nudgeSelection,
    setMeta,
    runNow,
  };
}
