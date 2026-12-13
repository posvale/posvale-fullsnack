// Shared agent-platform wiring — the ONE place that builds the merged agent
// context (catalog + almacén) and the combined action list from di. Used by both
// "Run now" (compile + interpret) and the inbox's Aplicar (replay a line's
// action.run). Reference-name maps are read near-static from the seed.
import type { Action } from "../../copilot/domain/action";
import type { AgentContext } from "../domain/agent-context";
import { catalogContextFrom } from "../../copilot/domain/catalog-context";
import { almacenContextFrom } from "../../almacen/domain/almacen-context";
import { catalogActions } from "../../copilot/actions/catalog-actions";
import { almacenActions } from "../../almacen/domain/actions/almacen-actions";
import { seedCategories } from "../../../infrastructure/mock/seed/categories";
import { seedStations } from "../../../infrastructure/mock/seed/stations";
import {
  productRepository,
  saveProduct,
  insumoRepository,
  proveedorRepository,
  purchaseOrderRepository,
} from "../../../di/container";

const categoryNames: ReadonlyMap<string, string> = new Map(
  seedCategories.map((c) => [c.id, c.name]),
);
const stationNames: ReadonlyMap<string, string> = new Map(
  seedStations.map((s) => [s.id, s.name]),
);

/** The merged action context every capability node's / proposal line's action runs through. */
export function buildAgentContext(): AgentContext {
  return {
    ...catalogContextFrom({ saveProduct, productRepository, categoryNames, stationNames }),
    ...almacenContextFrom({ insumoRepository, proveedorRepository, purchaseOrderRepository }),
  };
}

/** Every shipped action a proposal line might reference (catalog + almacén). */
export const agentActions: Action<AgentContext>[] = [...catalogActions, ...almacenActions];

const byName = new Map(agentActions.map((a) => [a.name, a]));

export function actionByName(name: string): Action<AgentContext> | undefined {
  return byName.get(name);
}
