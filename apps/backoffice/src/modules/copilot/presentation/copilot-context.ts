// Wires the copilot's `ctx` + driver from the composition root (ticket 04 §8) —
// the ONE place the copilot binds to di + the query cache, mirroring how the
// products list binds. Actions stay pure; only this file (and the driver) know
// about the container / queryClient. The id→name reference maps are read from the
// mock seed (near-static); refreshing them when categorías/estaciones change is
// the "reference-map freshness" open item (out of scope for the vertical).
import { useQueryClient } from "@tanstack/vue-query";
import { productRepository, saveProduct } from "../../../di/container";
import { seedCategories } from "../../../infrastructure/mock/seed/categories";
import { seedStations } from "../../../infrastructure/mock/seed/stations";
import { invalidateProducts } from "../../products/presentation/useProducts";
import { catalogContextFrom, type CatalogContext } from "../domain/catalog-context";
import { catalogActions } from "../actions/catalog-actions";
import { ClaudeDriver } from "../driver/claude-driver";
import { ScriptedDriver } from "../driver/scripted-driver";
import type { CopilotDriver } from "../driver/driver";
import { buildSystemPrompt } from "../system-prompt";
import type { CopilotRefs } from "./gen-ui/refs";

const categoryNames: ReadonlyMap<string, string> = new Map(
  seedCategories.map((c) => [c.id, c.name]),
);
const stationNames: ReadonlyMap<string, string> = new Map(
  seedStations.map((s) => [s.id, s.name]),
);

/** The action context, wired to di + the injected reference maps. */
export function buildCatalogContext(): CatalogContext {
  return catalogContextFrom({
    saveProduct,
    productRepository,
    categoryNames,
    stationNames,
  });
}

/** The gen-UI reference-name lookups (provided to the cards). */
export function buildCopilotRefs(): CopilotRefs {
  return {
    categoryName: (id) => (id ? (categoryNames.get(id) ?? "—") : "—"),
    stationName: (id) => (id ? (stationNames.get(id) ?? "—") : "—"),
  };
}

export type CopilotMode = "live" | "demo";

/**
 * Build the driver for the panel. `live` = the real ClaudeDriver over the relay;
 * `demo` = the offline ScriptedDriver (token-free, no key). Both invalidate
 * ['products'] on a write so the grid reflects the agent live.
 */
export function useCopilotDriver(mode: CopilotMode): CopilotDriver {
  const queryClient = useQueryClient();
  const ctx = buildCatalogContext();
  const invalidate = (): void => {
    void invalidateProducts(queryClient);
  };

  if (mode === "demo") {
    return new ScriptedDriver(catalogActions, ctx, {
      onWriteCommitted: invalidate,
    });
  }
  return new ClaudeDriver({
    actions: catalogActions,
    ctx,
    system: buildSystemPrompt(categoryNames, stationNames),
    invalidate,
  });
}
