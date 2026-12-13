// The flat list of addable canvas items — control-flow node types (ticket 09) +
// the capability bundles from the registry (ticket 05). ONE source of truth shared
// by the sidebar NodePalette and the connect-drop menu (drag a port to empty
// canvas → pick a node). Capability bundles surface only their proactive-safe
// writes, mirroring the palette (07 confinement).
import { NODE_META } from "../../node-meta";
import { capabilityRegistry } from "../../domain/registry/capability-registry";
import type { NodeType } from "../../domain/model/flow";

export type PaletteItem =
  | { kind: "node"; type: NodeType; label: string; icon: string; group: string; title?: string }
  | {
      kind: "capability";
      bundleRef: string;
      access: "read" | "write";
      label: string;
      icon: string;
      group: string;
      title?: string;
    };

/** The same items grouped by their `group`, preserving first-seen order — the
 *  shape the sidebar palette renders (headed sections). */
export function paletteGroups(): { group: string; items: PaletteItem[] }[] {
  const order: string[] = [];
  const byGroup = new Map<string, PaletteItem[]>();
  for (const item of paletteItems()) {
    if (!byGroup.has(item.group)) {
      byGroup.set(item.group, []);
      order.push(item.group);
    }
    byGroup.get(item.group)!.push(item);
  }
  return order.map((group) => ({ group, items: byGroup.get(group)! }));
}

/** Control-flow node types offered on the canvas (structural in/out + trigger are
 *  not hand-added — trigger is the fixed root, in/out belong to sub-flows). */
const CONTROL_NODES: NodeType[] = ["filtro", "condicion", "bucle", "ia", "salida"];

export function paletteItems(): PaletteItem[] {
  const nodes: PaletteItem[] = CONTROL_NODES.map((t) => ({
    kind: "node",
    type: t,
    label: t === "ia" ? "🤖 IA" : NODE_META[t].label,
    icon: NODE_META[t].icon,
    group: "Nodos",
  }));
  const read: PaletteItem[] = capabilityRegistry
    .filter((b) => b.access === "read")
    .map((b) => ({
      kind: "capability",
      bundleRef: b.key,
      access: "read",
      label: b.label,
      icon: "i-lucide-book-open",
      group: "Capacidades · leer",
      title: b.description,
    }));
  const write: PaletteItem[] = capabilityRegistry
    .filter((b) => b.access === "write" && b.proactiveWrite)
    .map((b) => ({
      kind: "capability",
      bundleRef: b.key,
      access: "write",
      label: b.label,
      icon: "i-lucide-pencil",
      group: "Capacidades · escribir",
      title: b.description,
    }));
  return [...nodes, ...read, ...write];
}
