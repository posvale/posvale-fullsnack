// Presentation metadata for the 10 node types — the ONE place the canvas, palette
// and inspector share a node's label / icon / tone. Keeps the `.vue`s free of
// scattered switch-on-type styling.
import type { Node, NodeType } from "./domain/model/flow";
import { capabilityByKey } from "./domain/registry/capability-registry";

export interface NodeMeta {
  label: string;
  icon: string;
  /** A tone key → a CSS accent (see FlowNode styles). */
  tone: "trigger" | "read" | "write" | "logic" | "ia" | "salida" | "structural";
}

export const NODE_META: Record<NodeType, NodeMeta> = {
  trigger: { label: "Disparador", icon: "i-lucide-alarm-clock", tone: "trigger" },
  filtro: { label: "Filtro", icon: "i-lucide-filter", tone: "logic" },
  condicion: { label: "Condición", icon: "i-lucide-git-branch", tone: "logic" },
  bucle: { label: "Bucle", icon: "i-lucide-repeat", tone: "logic" },
  ia: { label: "IA", icon: "i-lucide-sparkles", tone: "ia" },
  salida: { label: "Salida", icon: "i-lucide-flag", tone: "salida" },
  subflow: { label: "Subflujo", icon: "i-lucide-workflow", tone: "structural" },
  capability: { label: "Capacidad", icon: "i-lucide-plug", tone: "read" },
  input: { label: "Entrada", icon: "i-lucide-log-in", tone: "structural" },
  output: { label: "Salida", icon: "i-lucide-log-out", tone: "structural" },
};

/** A one-line summary of a node's config, shown under its title on the canvas. */
export function nodeSummary(node: Node): string {
  switch (node.type) {
    case "trigger": {
      const c = node.schedule.cadence;
      const map: Record<string, string> = {
        manual: "manual",
        hourly: "cada hora",
        daily: "cada día",
        weekly: "cada semana",
      };
      return node.schedule.at ? `${map[c]} · ${node.schedule.at}` : (map[c] ?? c);
    }
    case "capability": {
      const label = capabilityByKey(node.bundleRef)?.label ?? node.bundleRef ?? "(sin capacidad)";
      return `${label} · ${node.access === "write" ? "escribe" : "lee"}`;
    }
    case "bucle":
      return node.groupBy ? `agrupar por ${node.groupBy}` : "por elemento";
    case "condicion":
      return `${node.cases.length} caso(s) + defecto`;
    case "filtro":
      return node.predicate.field
        ? `${node.predicate.field} ${node.predicate.op}`
        : "(sin condición)";
    case "ia":
      return node.prompt ? node.prompt.slice(0, 46) + (node.prompt.length > 46 ? "…" : "") : "(sin instrucciones)";
    case "salida":
      return node.emit === "proposal" ? "propuesta" : "notificación";
    case "subflow":
      return node.flowRef || "(sin subflujo)";
    case "input":
      return node.inputKind;
    case "output":
      return node.outputKind;
  }
}

/** Integer cents → a Spanish euro string (e.g. 9680 → "96,80 €"). */
export function formatCents(cents: number | undefined): string {
  if (cents == null) return "—";
  return `${(cents / 100).toLocaleString("es-ES", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} €`;
}
