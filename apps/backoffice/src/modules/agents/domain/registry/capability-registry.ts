// The capability registry — the node palette (ticket 05). A curated, static CODE
// array (imported like `catalogActions`, NOT a PocketBase collection) that groups
// the shipped `Action[]` into domain × task-verb bundles a flow author picks from.
// The registry entry is the SOLE home of `domain` / `access` / `label` — the
// shipped `Action` type is untouched (no `domain`/`access`/`mutates` bolted on).
// No SDK, no Vue imported here (this lives under domain/).
import type { Action } from "../../../copilot/domain/action";
import { catalogActions } from "../../../copilot/actions/catalog-actions";
import { almacenActions } from "../../../almacen/domain/actions/almacen-actions";
import type { AgentContext } from "../agent-context";
import type { Envelope } from "../model/item";

/** A curated bundle of shipped actions, tagged with the metadata the palette
 *  and `compile` read. `proactiveWrite` is DERIVED (see `deriveProactiveWrite`). */
export interface CapabilityEntry {
  key: string;
  label: string;
  description: string;
  domain: "carta" | "almacen";
  access: "read" | "write";
  /** DERIVED: a write bundle whose every write action is Gated — so an unattended
   *  run can only ever `preview` it into a proposal line, never auto-commit. A
   *  bundle carrying an auto-write derives `false` and is excluded from proactive
   *  write nodes at `compile`. Never authored. */
  proactiveWrite: boolean;
  actions: Action<AgentContext>[];
  /**
   * For a WRITE bundle: build the gated action's args from an inbound envelope.
   * The ONE place domain field-mapping lives (no expression language, no node→node
   * remapping in the graph) — so the interpreter stays generic and the write node
   * only ever calls `preview(args)`. Returns `null` to skip (e.g. an empty group).
   */
  buildWriteArgs?: (env: Envelope) => Record<string, unknown> | null;
}

// The set of shipped action NAMES that mutate. Derived metadata kept HERE (not on
// `Action`) so the shipped contract stays untouched — `isWrite` is a small list,
// `isGated` reads the shipped `needsApproval` discriminant.
const WRITE_ACTION_NAMES = new Set<string>([
  // carta
  "createProduct",
  "updateProduct",
  "repriceProduct",
  "eightySixProduct",
  "unEightySixProduct",
  "bulkEightySix",
  "bulkUnEightySix",
  "bulkReprice",
  // almacen
  "createPurchaseOrder",
]);

/** A mutating action (by the small write-set). */
export function isWrite(action: Action<AgentContext>): boolean {
  return WRITE_ACTION_NAMES.has(action.name);
}

/** Gated ⟺ it carries a pure `preview` (the shipped discriminant). */
export function isGated(action: Action<AgentContext>): boolean {
  return action.needsApproval;
}

/**
 * The structural gate, derived not authored (ticket 05): a bundle is
 * proactive-write-safe ⟺ it is a write bundle AND every write action in it is
 * Gated. An auto-write (e.g. `createProduct`) has no `preview` to defer into a
 * proposal line, so any bundle containing one derives `false`.
 */
export function deriveProactiveWrite(
  access: "read" | "write",
  actions: Action<AgentContext>[],
): boolean {
  return access === "write" && actions.filter(isWrite).every(isGated);
}

// --- resolve action names → the shipped actions -----------------------------

const allActions: Action<AgentContext>[] = [...catalogActions, ...almacenActions];
const byName = new Map(allActions.map((a) => [a.name, a]));

function pick(...names: string[]): Action<AgentContext>[] {
  return names.map((name) => {
    const action = byName.get(name);
    if (!action) throw new Error(`capability-registry: unknown action «${name}»`);
    return action;
  });
}

/** Build an entry with `proactiveWrite` derived from its actions. */
function entry(e: Omit<CapabilityEntry, "proactiveWrite">): CapabilityEntry {
  return { ...e, proactiveWrite: deriveProactiveWrite(e.access, e.actions) };
}

/**
 * First cut = 4 entries, ZERO new actions (ticket 05). Grain is domain × task-
 * verb. `carta.precios` and `almacen.proponerCompras` are write bundles whose
 * every write is Gated → `proactiveWrite: true`.
 */
export const capabilityRegistry: CapabilityEntry[] = [
  entry({
    key: "carta.leer",
    label: "Carta · leer",
    description: "Consultar el catálogo de productos.",
    domain: "carta",
    access: "read",
    actions: pick("listProducts"),
  }),
  entry({
    key: "carta.precios",
    label: "Carta · precios",
    description: "Proponer cambios de precio (individuales y en bloque).",
    domain: "carta",
    access: "write",
    actions: pick("repriceProduct", "bulkReprice"),
  }),
  entry({
    key: "almacen.leerStock",
    label: "Almacén · leer stock",
    description: "Consultar existencias e insumos bajo mínimos.",
    domain: "almacen",
    access: "read",
    actions: pick("listLowStock", "listInsumos"),
  }),
  entry({
    key: "almacen.proponerCompras",
    label: "Almacén · proponer compras",
    description: "Proponer pedidos de compra a proveedores.",
    domain: "almacen",
    access: "write",
    actions: pick("createPurchaseOrder"),
    // One PO per inbound group (the bucle emits one group per proveedor): order
    // each low insumo up to par. Costs resolve in the action's `preview`.
    buildWriteArgs: (env) => {
      const first = env.items[0];
      if (!first) return null;
      const supplier_id = first.supplier_id;
      if (typeof supplier_id !== "string") return null;
      return {
        supplier_id,
        lines: env.items.map((i) => ({ insumo_id: i.insumo_id, qty: i.order_qty })),
      };
    },
  }),
];

/** Look up a bundle by key (used by `compile` to resolve node refs). */
export function capabilityByKey(key: string): CapabilityEntry | undefined {
  return capabilityRegistry.find((e) => e.key === key);
}
