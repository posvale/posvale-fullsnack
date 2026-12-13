<script setup lang="ts">
// The flow canvas (ticket 08), on Vue Flow — arrowheaded edges, drag-to-connect,
// zoom/pan and fit-view come from the library rather than hand-rolled SVG. The
// domain `Flow` stays the source of truth and framework-free: we map its
// nodes/edges into Vue Flow's shape, write positions back on drag-stop, and add
// edges via `vm.connect` on port-drag. Vue Flow lives ONLY in this presentation
// layer — nothing here leaks into the flow model (ticket 04 seam preserved).
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { VueFlow, useVueFlow, MarkerType, SelectionMode } from "@vue-flow/core";
import { Background } from "@vue-flow/background";
import CanvasNode from "./CanvasNode.vue";
import ConnectDropMenu from "./ConnectDropMenu.vue";
import CanvasContextMenu, { type CtxItem } from "./CanvasContextMenu.vue";
import CanvasToolbar, { type CanvasTool, type ZoomCmd } from "./CanvasToolbar.vue";
import { layoutFlow, type LayoutDirection } from "./auto-layout";
import { alignBoxes, type AlignOp } from "./align";
import type { PaletteItem } from "../palette/palette-items";
import { IN_PORT, OUT_PORT, edgeKey, type Node } from "../../domain/model/flow";
import type { FlowEditorVm } from "../view-models/useFlowEditor";

import "@vue-flow/core/dist/style.css";

const props = defineProps<{ vm: FlowEditorVm }>();

// Bind the composable to the SAME store the rendered <VueFlow> uses via a shared
// id — without it useVueFlow() gets a separate default store and the event hooks
// below never fire. <VueFlow> removes the store on unmount, so a fixed id is safe
// (only one canvas mounts at a time).
const VF_ID = "flow-editor-canvas";
const {
  onNodeDragStop,
  onConnect,
  onConnectStart,
  onConnectEnd,
  onNodesChange,
  onNodeContextMenu,
  onPaneContextMenu,
  onSelectionContextMenu,
  screenToFlowCoordinate,
  getSelectedNodes,
  getSelectedEdges,
  getNodes,
  addSelectedNodes,
  removeSelectedNodes,
  updateNodeInternals,
  fitView,
  zoomIn,
  zoomOut,
  zoomTo,
} = useVueFlow(VF_ID);

// ----- tools + zoom (bottom toolbar) -----
const tool = ref<CanvasTool>("select");
const zoom = ref(1);
// Pending auto-organize direction — non-null while the confirm dialog is open
// (it destroys manual positions, so we confirm first). Set from the top action
// bar or the pane context menu.
const pendingArrange = ref<LayoutDirection | null>(null);

function onZoom(cmd: ZoomCmd): void {
  if (cmd === "in") void zoomIn();
  else if (cmd === "out") void zoomOut();
  else if (cmd === "fit") void fitView({ maxZoom: 1, padding: 0.2 });
  else void zoomTo(cmd);
}

/** Ask to auto-organize in `direction` — opens the confirm dialog. */
function requestAutoArrange(direction: LayoutDirection): void {
  pendingArrange.value = direction;
}
/** Confirm-modal action: close the dialog, then run the pending layout. */
function onArrange(): void {
  const direction = pendingArrange.value;
  pendingArrange.value = null;
  if (direction) void autoFormat(direction);
}

// Minimal local shapes for the Vue Flow graph. Deliberately NOT the library's
// Node/Edge generics: those are excessively deep AND collide with @nuxt/ui's
// motion HTMLAttributes augmentation (`domAttributes`). A shallow local type
// binds cleanly to <VueFlow> and carries the live domain node in `data`.
interface VfNode {
  id: string;
  type: string;
  position: { x: number; y: number };
  data: { node: Node; linkedIn: boolean; orient: LayoutDirection };
}
interface VfEdge {
  id: string;
  source: string;
  target: string;
  sourceHandle: string;
  targetHandle: string;
  type: string;
  markerEnd: { type: MarkerType; color: string };
  /** "edge-sel" when either endpoint is in the current selection (highlight). */
  class: string;
}

// Arrowhead is a <polyline> with an inline fill/stroke — colour it via the marker
// object (CSS can't override inline style); the CSS var re-resolves per theme.
const ARROW = { type: MarkerType.ArrowClosed, color: "var(--muted)" };

const nodes = ref<VfNode[]>([]);
const edges = ref<VfEdge[]>([]);

function rebuild(): void {
  const flow = props.vm.flow.value;
  if (!flow) {
    nodes.value = [];
    edges.value = [];
    return;
  }
  // A target that's already wired → non-connectable `in` handle (a node keeps a
  // single parent; fan-out from a source is allowed, so sources stay open).
  const linkedIn = new Set(flow.edges.map((e) => e.to));
  const orient: LayoutDirection = flow.layout ?? "horizontal";
  const sel = new Set(props.vm.selectedIds.value);
  nodes.value = flow.nodes.map((n) => ({
    id: n.id,
    type: "flow",
    position: { x: n.x, y: n.y },
    // The live domain node object → inspector edits reflect without a rebuild.
    data: { node: n, linkedIn: linkedIn.has(n.id), orient },
  }));
  edges.value = flow.edges.map((e) => ({
    id: edgeKey(e),
    source: e.from,
    target: e.to,
    sourceHandle: e.fromPort,
    targetHandle: e.toPort,
    type: "smoothstep",
    markerEnd: ARROW,
    class: sel.has(e.from) || sel.has(e.to) ? "edge-sel" : "",
  }));
}

// Rebuild on STRUCTURAL change (load, add/delete node, add/remove edge) or an
// undo/redo (`rev` bumps) — never on pure drag, so Vue Flow keeps owning live drag.
const structureSig = computed(() => {
  const f = props.vm.flow.value;
  if (!f) return "";
  return `${props.vm.rev.value}#${f.id}#${f.nodes.map((n) => n.id).join(",")}#${f.edges.map(edgeKey).join(",")}`;
});
watch(
  structureSig,
  () => {
    rebuild();
    // Handle sides depend on the flow's orientation; re-measure so Vue Flow routes
    // edges to the current sides (else a loaded/undone vertical flow keeps stale
    // left/right bounds and the arrows loop out sideways).
    void nextTick(() => updateNodeInternals());
  },
  { immediate: true },
);

// Highlight the edges touching the current selection without a structural rebuild.
watch(
  () => props.vm.selectedIds.value,
  (ids) => {
    const set = new Set(ids);
    for (const e of edges.value) e.class = set.has(e.source) || set.has(e.target) ? "edge-sel" : "";
  },
);

onNodeDragStop(({ nodes: dragged }) => {
  const cur = props.vm.flow.value?.nodes ?? [];
  const moved = dragged.some((n) => {
    const dn = cur.find((x) => x.id === n.id);
    return dn && (dn.x !== Math.round(n.position.x) || dn.y !== Math.round(n.position.y));
  });
  if (moved) props.vm.snapshot(); // undo point BEFORE writing the new positions
  for (const n of dragged) props.vm.moveNode(n.id, n.position.x, n.position.y);
  void props.vm.persist();
});

// ----- connect-drop: drag a port to empty canvas → node picker -----
// Track the source handle of an in-flight connection; if it lands on a valid
// target `onConnect` fires (madeConnection=true) and no menu opens. Dropping on
// empty pane leaves madeConnection=false → open the picker at the drop point.
let pendingFrom: { node: string; port: string } | null = null;
let madeConnection = false;
// `from` is null when adding an unwired node from the pane context menu.
const picker = ref<{
  x: number;
  y: number;
  flowX: number;
  flowY: number;
  from: { node: string; port: string } | null;
} | null>(null);

/** Open the node picker at a screen point (clamped to the viewport) that will
 *  create a node at (flowX, flowY), optionally wiring it from `from`. */
function openPicker(
  screenX: number,
  screenY: number,
  flowX: number,
  flowY: number,
  from: { node: string; port: string } | null,
): void {
  const mx = Math.max(8, Math.min(screenX, window.innerWidth - 228));
  const my = Math.max(8, Math.min(screenY, window.innerHeight - 328));
  picker.value = { x: mx, y: my, flowX, flowY, from };
}

onConnectStart(({ nodeId, handleId }) => {
  madeConnection = false;
  pendingFrom = nodeId ? { node: nodeId, port: handleId ?? OUT_PORT } : null;
});

onConnect((c) => {
  madeConnection = true;
  if (!c.source || !c.target) return;
  void props.vm.connect(c.source, c.sourceHandle ?? OUT_PORT, c.target, c.targetHandle ?? IN_PORT);
});

function pointerXY(e: MouseEvent | TouchEvent): { x: number; y: number } {
  if ("clientX" in e) return { x: e.clientX, y: e.clientY };
  const t = e.changedTouches[0] ?? e.touches[0];
  return { x: t?.clientX ?? 0, y: t?.clientY ?? 0 };
}

onConnectEnd((event) => {
  const from = pendingFrom;
  pendingFrom = null;
  if (madeConnection || !from || !event) return;
  const { x, y } = pointerXY(event);
  const flow = screenToFlowCoordinate({ x, y });
  // Node drops at the true point; the picker screen position is clamped so it
  // never spills past the viewport edge (max menu box ≈ 220×320).
  openPicker(x, y, flow.x, flow.y, from);
});

function onPick(item: PaletteItem): void {
  const p = picker.value;
  picker.value = null;
  if (!p) return;
  const from = p.from ?? undefined;
  if (item.kind === "capability") {
    void props.vm.addNodeAt("capability", p.flowX, p.flowY, {
      bundleRef: item.bundleRef,
      access: item.access,
      from,
    });
  } else {
    void props.vm.addNodeAt(item.type, p.flowX, p.flowY, { from });
  }
}

// ----- auto-format: tidy layered layout + fit at ≤100% zoom -----
async function autoFormat(direction: LayoutDirection = "horizontal"): Promise<void> {
  const flow = props.vm.flow.value;
  if (!flow) return;
  // Records the layout direction + positions as one undo step (snapshots + persists).
  await props.vm.autoLayout(direction, layoutFlow(flow, direction));
  rebuild(); // positions/orientation changed but structure didn't → push into Vue Flow
  await nextTick();
  updateNodeInternals(); // re-route edges to the new handle sides before fitting
  void fitView({ maxZoom: 1, padding: 0.2 });
}

// ----- selection sync + align -----
// Vue Flow owns the selection (click / marquee / shift-click). Mirror it into the
// VM: `selectedIds` (drives the header align bar) and `selectedId` (the inspector,
// only meaningful for a single node). getSelectedNodes is a computed exposed by
// the store — read it defensively (ref or plain array) without leaking `any`.
interface SelNode {
  id: string;
  position: { x: number; y: number };
  dimensions?: { width: number; height: number };
}
function readSelection(): SelNode[] {
  const g = getSelectedNodes as unknown as SelNode[] | { value: SelNode[] };
  return Array.isArray(g) ? g : (g.value ?? []);
}

onNodesChange(() => {
  void nextTick(() => {
    const ids = readSelection().map((n) => n.id);
    if (ids.join(",") === props.vm.selectedIds.value.join(",")) return;
    props.vm.setSelection(ids);
  });
});

/** Align/distribute the current selection (≥2 nodes). Uses Vue Flow's measured
 *  dimensions for center/right/bottom math; applies via the VM, then rebuilds. */
async function alignSelected(op: AlignOp): Promise<void> {
  const sel = readSelection();
  if (sel.length < 2) return;
  const boxes = sel.map((n) => ({
    id: n.id,
    x: n.position.x,
    y: n.position.y,
    w: n.dimensions?.width ?? 180,
    h: n.dimensions?.height ?? 60,
  }));
  const positions = alignBoxes(boxes, op);
  if (!Object.keys(positions).length) return;
  await props.vm.setPositions(positions);
  rebuild();
}

// Exposed for the editor action bar (which lives in the header, outside the
// canvas). These read Vue Flow's live selection, so they stay in the canvas.
defineExpose({
  alignSelected,
  deleteSelection,
  duplicate,
  copy,
  paste: pasteNodes,
  selectAll,
  fitToSelection,
  requestAutoArrange,
});

// ----- right-click context menu -----
// Vue Flow's pane/node/selection context-menu hooks drive one floating menu; the
// items differ per target (empty pane · single node · multi-selection). The menu
// is presentational — it emits an action id we dispatch here.
const ctxMenu = ref<{ x: number; y: number; items: CtxItem[] } | null>(null);
let ctxNodeId: string | null = null;
let ctxFlowPt = { x: 0, y: 0 }; // flow coords under the right-click (for "add node")
let ctxScreenPt = { x: 0, y: 0 };

const ALIGN_SUB: CtxItem[] = [
  { id: "left", label: "Izquierda", icon: "i-lucide-align-start-vertical" },
  { id: "hcenter", label: "Centro horizontal", icon: "i-lucide-align-center-vertical" },
  { id: "right", label: "Derecha", icon: "i-lucide-align-end-vertical" },
  { id: "top", label: "Arriba", icon: "i-lucide-align-start-horizontal" },
  { id: "vcenter", label: "Centro vertical", icon: "i-lucide-align-center-horizontal" },
  { id: "bottom", label: "Abajo", icon: "i-lucide-align-end-horizontal" },
];
const ARRANGE_SUB: CtxItem[] = [
  { id: "arrange:horizontal", label: "Horizontal", icon: "i-lucide-move-horizontal" },
  { id: "arrange:vertical", label: "Vertical", icon: "i-lucide-move-vertical" },
];

/** Open the context menu at a screen point (clamped to the viewport). */
function openCtx(screenX: number, screenY: number, items: CtxItem[]): void {
  const flow = screenToFlowCoordinate({ x: screenX, y: screenY });
  ctxFlowPt = { x: flow.x, y: flow.y };
  ctxScreenPt = { x: screenX, y: screenY };
  const x = Math.max(8, Math.min(screenX, window.innerWidth - 210));
  const y = Math.max(8, Math.min(screenY, window.innerHeight - 340));
  picker.value = null;
  ctxMenu.value = { x, y, items };
}

function paneMenu(): CtxItem[] {
  const hasNodes = (props.vm.flow.value?.nodes.length ?? 0) > 0;
  return [
    { id: "add-node", label: "Añadir nodo…", icon: "i-lucide-plus" },
    { id: "paste", label: "Pegar", icon: "i-lucide-clipboard-paste", disabled: !props.vm.canPaste.value },
    { id: "select-all", label: "Seleccionar todo", icon: "i-lucide-box-select", disabled: !hasNodes },
    { id: "d1", divider: true },
    {
      id: "arrange",
      label: "Auto-organizar",
      icon: "i-lucide-layout-dashboard",
      disabled: !hasNodes,
      children: ARRANGE_SUB,
    },
    { id: "fit", label: "Ajustar a pantalla", icon: "i-lucide-maximize", disabled: !hasNodes },
  ];
}

function nodeMenu(nodeId: string): CtxItem[] {
  const node = props.vm.flow.value?.nodes.find((n) => n.id === nodeId);
  const canNext = !!node && node.type !== "salida" && node.type !== "output";
  return [
    ...(canNext ? [{ id: "add-next", label: "Añadir siguiente…", icon: "i-lucide-plus" }] : []),
    { id: "duplicate", label: "Duplicar", icon: "i-lucide-copy-plus" },
    { id: "copy", label: "Copiar", icon: "i-lucide-clipboard-copy" },
    { id: "d1", divider: true },
    { id: "delete", label: "Eliminar", icon: "i-lucide-trash-2", danger: true },
  ];
}

function selectionMenu(): CtxItem[] {
  const n = props.vm.selectedIds.value.length;
  return [
    { id: "duplicate", label: "Duplicar", icon: "i-lucide-copy-plus" },
    { id: "copy", label: "Copiar", icon: "i-lucide-clipboard-copy" },
    { id: "d1", divider: true },
    { id: "align", label: "Alinear", icon: "i-lucide-align-center-horizontal", children: ALIGN_SUB },
    {
      id: "distribute",
      label: "Distribuir",
      icon: "i-lucide-align-horizontal-distribute-center",
      children: [
        { id: "dist-h", label: "Horizontal", icon: "i-lucide-align-horizontal-distribute-center", disabled: n < 3 },
        { id: "dist-v", label: "Vertical", icon: "i-lucide-align-vertical-distribute-center", disabled: n < 3 },
      ],
    },
    { id: "d2", divider: true },
    { id: "delete", label: "Eliminar", icon: "i-lucide-trash-2", danger: true },
  ];
}

onPaneContextMenu((event) => {
  (event as Event).preventDefault?.();
  ctxNodeId = null;
  const { x, y } = pointerXY(event);
  openCtx(x, y, paneMenu());
});

onNodeContextMenu(({ event, node }) => {
  (event as Event).preventDefault?.();
  const { x, y } = pointerXY(event);
  const sel = props.vm.selectedIds.value;
  if (sel.length > 1 && sel.includes(node.id)) {
    ctxNodeId = null;
    openCtx(x, y, selectionMenu());
  } else {
    selectNodesById([node.id]);
    ctxNodeId = node.id;
    openCtx(x, y, nodeMenu(node.id));
  }
});

onSelectionContextMenu(({ event }) => {
  (event as Event).preventDefault?.();
  ctxNodeId = null;
  const { x, y } = pointerXY(event);
  openCtx(x, y, selectionMenu());
});

/** Dispatch a chosen context-menu action id. */
function onCtxSelect(id: string): void {
  ctxMenu.value = null;
  if (id === "add-node") {
    openPicker(ctxScreenPt.x, ctxScreenPt.y, ctxFlowPt.x, ctxFlowPt.y, null);
  } else if (id === "add-next" && ctxNodeId) {
    const node = props.vm.flow.value?.nodes.find((n) => n.id === ctxNodeId);
    if (!node) return;
    const port = node.type === "condicion" ? (node.cases[0]?.port ?? OUT_PORT) : OUT_PORT;
    openPicker(ctxScreenPt.x, ctxScreenPt.y, node.x + 240, node.y, { node: node.id, port });
  } else if (id === "paste") {
    void pasteNodes();
  } else if (id === "select-all") {
    selectAll();
  } else if (id === "fit") {
    fitToSelection();
  } else if (id === "arrange:horizontal") {
    requestAutoArrange("horizontal");
  } else if (id === "arrange:vertical") {
    requestAutoArrange("vertical");
  } else if (id === "duplicate") {
    void duplicate();
  } else if (id === "copy") {
    copy();
  } else if (id === "delete") {
    void deleteSelection();
  } else {
    void alignSelected(id as AlignOp);
  }
}

// ----- keyboard shortcuts (single dispatcher) -----
// Vue Flow's store getters (getNodes/getSelected*) are computeds; read them
// defensively (ref or plain array) without leaking `any`.
function storeArray<T>(v: unknown): T[] {
  const g = v as T[] | { value?: T[] };
  return Array.isArray(g) ? g : (g.value ?? []);
}
const selectedNodeIds = () => storeArray<{ id: string }>(getSelectedNodes).map((n) => n.id);
const selectedEdgeIds = () => storeArray<{ id: string }>(getSelectedEdges).map((e) => e.id);

/** Set the canvas selection to exactly these node ids (used after paste/duplicate,
 *  and by select-all). Vue Flow's select helpers take GraphNode[] — the store's
 *  own objects, passed through unchanged. */
function selectNodesById(ids: string[]): void {
  const set = new Set(ids);
  const all = storeArray<{ id: string }>(getNodes);
  removeSelectedNodes(storeArray(getSelectedNodes));
  addSelectedNodes(all.filter((n) => set.has(n.id)) as never);
}

async function deleteSelection(): Promise<void> {
  const nodeIds = selectedNodeIds();
  const edgeIds = selectedEdgeIds();
  if (nodeIds.length || edgeIds.length) await props.vm.deleteElements(nodeIds, edgeIds);
}
async function duplicate(): Promise<void> {
  const ids = selectedNodeIds();
  if (!ids.length) return;
  const newIds = await props.vm.duplicateSelection(ids);
  await nextTick();
  selectNodesById(newIds);
}
function copy(): void {
  const ids = selectedNodeIds();
  if (ids.length) props.vm.copySelection(ids);
}
async function pasteNodes(): Promise<void> {
  const newIds = await props.vm.paste();
  if (!newIds.length) return;
  await nextTick();
  selectNodesById(newIds);
}
async function nudge(key: string, big: boolean): Promise<void> {
  const ids = selectedNodeIds();
  if (!ids.length) return;
  const step = big ? 100 : 20; // one grid cell, or five with Shift
  const dx = key === "ArrowLeft" ? -step : key === "ArrowRight" ? step : 0;
  const dy = key === "ArrowUp" ? -step : key === "ArrowDown" ? step : 0;
  if (!dx && !dy) return;
  await props.vm.nudgeSelection(ids, dx, dy);
  rebuild();
}
function selectAll(): void {
  selectNodesById(storeArray<{ id: string }>(getNodes).map((n) => n.id));
}
function fitToSelection(): void {
  const ids = selectedNodeIds();
  void fitView(ids.length ? { nodes: ids, maxZoom: 1, padding: 0.3 } : { maxZoom: 1, padding: 0.2 });
}

function onKey(e: KeyboardEvent): void {
  const t = e.target as HTMLElement | null;
  if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) {
    return; // let form controls own the keystroke (incl. their native undo/typeahead)
  }
  const mod = e.metaKey || e.ctrlKey;
  const key = e.key;

  if (mod) {
    const k = key.toLowerCase();
    if (k === "z") {
      e.preventDefault();
      if (e.shiftKey) props.vm.redo();
      else props.vm.undo();
    } else if (k === "y") {
      e.preventDefault();
      props.vm.redo();
    } else if (k === "d") {
      e.preventDefault();
      void duplicate();
    } else if (k === "a") {
      if (!storeArray(getNodes).length) return; // nothing to select → let the browser
      e.preventDefault();
      selectAll();
    } else if (k === "c") {
      if (selectedNodeIds().length) {
        e.preventDefault();
        copy();
      }
    } else if (k === "v" && props.vm.canPaste.value) {
      e.preventDefault();
      void pasteNodes();
    }
    return;
  }
  if (e.altKey) return;

  if (key === "v" || key === "V") {
    tool.value = "select";
  } else if (key === "h" || key === "H") {
    tool.value = "pan";
  } else if (key === "Delete" || key === "Backspace") {
    e.preventDefault();
    void deleteSelection();
  } else if (key === "f" || key === "F") {
    fitToSelection();
  } else if (key.startsWith("Arrow")) {
    e.preventDefault();
    void nudge(key, e.shiftKey);
  }
}
onMounted(() => window.addEventListener("keydown", onKey));
onBeforeUnmount(() => window.removeEventListener("keydown", onKey));

// Select tool: pane-drag draws a marquee (no pan). Hand tool: pane-drag pans.
// Space always pans (panActivationKeyCode), matching Figma.
const panOnDrag = computed(() => tool.value === "pan");
const selectionKeyCode = computed<boolean | null>(() => (tool.value === "select" ? true : null));
</script>

<template>
  <div class="canvas-host" :class="`tool-${tool}`">
    <VueFlow
      :id="VF_ID"
      v-model:nodes="nodes"
      v-model:edges="edges"
      :default-edge-options="{ type: 'smoothstep', markerEnd: ARROW }"
      :min-zoom="0.3"
      :max-zoom="1.75"
      :snap-to-grid="true"
      :snap-grid="[20, 20]"
      :pan-on-drag="panOnDrag"
      :selection-key-code="selectionKeyCode"
      :selection-mode="SelectionMode.Partial"
      :pan-activation-key-code="'Space'"
      :delete-key-code="null"
      fit-view-on-init
      @viewport-change="zoom = $event.zoom"
    >
      <Background
        variant="dots"
        :gap="20"
        :size="2"
        color="color-mix(in srgb, var(--ink) 26%, transparent)"
      />
      <template #node-flow="nodeProps">
        <CanvasNode
          :node="nodeProps.data.node"
          :selected="nodeProps.selected"
          :linked-in="nodeProps.data.linkedIn"
          :orient="nodeProps.data.orient"
        />
      </template>
    </VueFlow>

    <CanvasToolbar
      :tool="tool"
      :zoom="zoom"
      @update:tool="tool = $event"
      @zoom="onZoom"
    />

    <ConnectDropMenu
      v-if="picker"
      :x="picker.x"
      :y="picker.y"
      @select="onPick"
      @close="picker = null"
    />

    <CanvasContextMenu
      v-if="ctxMenu"
      :x="ctxMenu.x"
      :y="ctxMenu.y"
      :items="ctxMenu.items"
      @select="onCtxSelect"
      @close="ctxMenu = null"
    />

    <UModal
      :open="pendingArrange !== null"
      title="Auto-organizar el lienzo"
      @update:open="(v: boolean) => { if (!v) pendingArrange = null }"
    >
      <template #body>
        <p class="confirm-txt">
          Se recolocarán <strong>todos</strong> los nodos en una disposición ordenada
          ({{ pendingArrange === "vertical" ? "vertical" : "horizontal" }}) y se ajustará el zoom.
          Perderás las posiciones actuales. ¿Continuar?
        </p>
      </template>
      <template #footer>
        <div class="confirm-actions">
          <UButton color="neutral" variant="ghost" @click="pendingArrange = null">Cancelar</UButton>
          <UButton color="primary" @click="onArrange">Auto-organizar</UButton>
        </div>
      </template>
    </UModal>
  </div>
</template>

<style scoped>
.canvas-host {
  height: 100%;
  width: 100%;
  min-width: 0;
  min-height: 0;
  background: var(--bg);
}
/* edges: themed line + arrowhead, accent on hover/selection. Uses --muted (a
   legible text tone) rather than --line-strong, which is too low-contrast against
   the canvas fill (the "can't see the union lines" report). */
.canvas-host :deep(.vue-flow__edge-path) {
  stroke: var(--muted);
  stroke-width: 2;
}
.canvas-host :deep(.vue-flow__edge:hover .vue-flow__edge-path),
.canvas-host :deep(.vue-flow__edge.selected .vue-flow__edge-path) {
  stroke: var(--accent);
}
/* a selected node lights up the edges touching it (edge-sel is set per selection) */
.canvas-host :deep(.vue-flow__edge.edge-sel .vue-flow__edge-path) {
  stroke: var(--accent);
  stroke-width: 2.5;
}
/* let the node box own its own shadow/border (no Vue Flow node chrome) */
.canvas-host :deep(.vue-flow__node) {
  background: transparent;
  border: none;
  padding: 0;
  width: auto;
}
/* Hand tool → grab cursor on the pane (nodes keep their own cursor). */
.canvas-host.tool-pan :deep(.vue-flow__pane) {
  cursor: grab;
}
.canvas-host.tool-pan :deep(.vue-flow__pane.dragging) {
  cursor: grabbing;
}
/* marquee selection box */
.canvas-host :deep(.vue-flow__selection) {
  background: color-mix(in srgb, var(--accent) 12%, transparent);
  border: 1px solid var(--accent);
}
.confirm-txt {
  font-size: 13.5px;
  line-height: 1.5;
  color: var(--ink);
}
.confirm-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
