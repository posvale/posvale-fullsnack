// The flow-as-data model (ticket 04 + node model 09). ONE `Flow` container holds a
// discriminated `Node[]` (on `type`) + an `Edge[]`; a sub-flow is just a `Flow`
// with `kind:'subflow'`. Schema-first (zod) so the discriminated union has ONE
// source of truth and can be parsed at the repo boundary (flat JSON on disk → the
// typed union). Node type keys are ASCII (`condicion`, `ia`) for JSON/compare
// safety; the accented display labels live in the presentation layer.
// Framework-free (no Vue/SDK). Every node carries user-controlled `x/y`.
import { z } from "zod/v4";
import { predicateSchema } from "./item";

// ---- shared pieces ---------------------------------------------------------

/** Trigger cadences (mock scheduler + the ⚙/trigger inspector). */
export const TRIGGER_CADENCES = ["manual", "hourly", "daily", "weekly"] as const;
export type TriggerCadence = (typeof TRIGGER_CADENCES)[number];

const scheduleSchema = z.object({
  cadence: z.enum(TRIGGER_CADENCES),
  /** HH:mm for daily/weekly; ignored otherwise. */
  at: z.string().optional(),
});

/** Guardrail config (ticket 07) — real-now editable/persisted fields; the actual
 *  abort/overlap enforcement is backend-handoff (the 🤖 node is faked). */
const limitsSchema = z.object({
  max_cost_cents: z.number().int().min(0).optional(),
  timeout_seconds: z.number().int().min(0).optional(),
  max_iterations: z.number().int().min(1).optional(),
});
export type FlowLimits = z.infer<typeof limitsSchema>;

const baseFields = { id: z.string(), x: z.number(), y: z.number() };

// ---- the 10 node schemas ---------------------------------------------------

const triggerNodeSchema = z.object({
  ...baseFields,
  type: z.literal("trigger"),
  source: z.enum(["schedule", "manual"]),
  schedule: scheduleSchema,
  limits: limitsSchema.optional(),
});

const filtroNodeSchema = z.object({
  ...baseFields,
  type: z.literal("filtro"),
  predicate: predicateSchema,
});

/** One labelled output port of a condición — items matching its predicate route
 *  here; unmatched items fall to the implicit `default` port. */
const conditionCaseSchema = z.object({
  port: z.string(),
  label: z.string(),
  predicate: predicateSchema,
});
export type ConditionCase = z.infer<typeof conditionCaseSchema>;

const condicionNodeSchema = z.object({
  ...baseFields,
  type: z.literal("condicion"),
  cases: z.array(conditionCaseSchema),
});

const bucleNodeSchema = z.object({
  ...baseFields,
  type: z.literal("bucle"),
  /** When set, iterate one group per distinct value of this field (e.g.
   *  `supplier_id` → one iteration per proveedor); else iterate items 1:1. */
  groupBy: z.string().optional(),
});

const iaNodeSchema = z.object({
  ...baseFields,
  type: z.literal("ia"),
  prompt: z.string(),
  /** The capability bundles this 🤖 node may use — its tool union, nothing
   *  outside (ticket 07 confinement). */
  grantedBundleRefs: z.array(z.string()),
});

const salidaNodeSchema = z.object({
  ...baseFields,
  type: z.literal("salida"),
  emit: z.enum(["proposal", "notification"]),
  /** Overrides the global default expiry when a `proponer` sets one. */
  expires_at: z.string().optional(),
});

const subflowNodeSchema = z.object({
  ...baseFields,
  type: z.literal("subflow"),
  flowRef: z.string(),
});

const capabilityNodeSchema = z.object({
  ...baseFields,
  type: z.literal("capability"),
  bundleRef: z.string(),
  access: z.enum(["read", "write"]),
  params: z.record(z.string(), z.unknown()).optional(),
});

/** Structural nodes for `kind:'subflow'` (04 §2). */
const inputNodeSchema = z.object({
  ...baseFields,
  type: z.literal("input"),
  inputKind: z.string(),
});
const outputNodeSchema = z.object({
  ...baseFields,
  type: z.literal("output"),
  /** `'none'` for a side-effect-only sub-flow. */
  outputKind: z.string(),
});

export const nodeSchema = z.discriminatedUnion("type", [
  triggerNodeSchema,
  filtroNodeSchema,
  condicionNodeSchema,
  bucleNodeSchema,
  iaNodeSchema,
  salidaNodeSchema,
  subflowNodeSchema,
  capabilityNodeSchema,
  inputNodeSchema,
  outputNodeSchema,
]);
export type Node = z.infer<typeof nodeSchema>;
export type NodeType = Node["type"];

export type TriggerNode = z.infer<typeof triggerNodeSchema>;
export type FiltroNode = z.infer<typeof filtroNodeSchema>;
export type CondicionNode = z.infer<typeof condicionNodeSchema>;
export type BucleNode = z.infer<typeof bucleNodeSchema>;
export type AiNode = z.infer<typeof iaNodeSchema>;
export type SalidaNode = z.infer<typeof salidaNodeSchema>;
export type SubflowNode = z.infer<typeof subflowNodeSchema>;
export type CapabilityNode = z.infer<typeof capabilityNodeSchema>;
export type InputNode = z.infer<typeof inputNodeSchema>;
export type OutputNode = z.infer<typeof outputNodeSchema>;

// ---- edges + flow ----------------------------------------------------------

/** A directed wire. `fromPort` selects a condición's named output (or `out` for
 *  every other node); `toPort` is `in`. `salida` has no outgoing edge. */
export const edgeSchema = z.object({
  from: z.string(),
  fromPort: z.string(),
  to: z.string(),
  toPort: z.string(),
});
export type Edge = z.infer<typeof edgeSchema>;

/** A stable identity for an edge (edges have no id of their own) — used as the
 *  Vue Flow edge id and to target edges for selection/deletion. */
export const edgeKey = (e: Edge): string => `${e.from}|${e.fromPort}->${e.to}|${e.toPort}`;

export const FLOW_KINDS = ["agent", "subflow"] as const;
export type FlowKind = (typeof FLOW_KINDS)[number];

/** How the canvas reads the graph — set by auto-organize, and what the node
 *  connection handles orient to (left→right vs top→bottom). Optional/absent means
 *  the default horizontal reading. */
export const FLOW_LAYOUTS = ["horizontal", "vertical"] as const;
export type FlowLayout = (typeof FLOW_LAYOUTS)[number];

export const flowSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  kind: z.enum(FLOW_KINDS),
  nodes: z.array(nodeSchema),
  edges: z.array(edgeSchema),
  enabled: z.boolean(),
  owner: z.string(),
  layout: z.enum(FLOW_LAYOUTS).optional(),
});
export type Flow = z.infer<typeof flowSchema>;

/** The single output port every non-condición node emits from. */
export const OUT_PORT = "out";
/** The default (unmatched) output port of a condición. */
export const DEFAULT_PORT = "default";
/** The single input port every node receives on. */
export const IN_PORT = "in";
