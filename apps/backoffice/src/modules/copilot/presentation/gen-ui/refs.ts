// The reference-name lookups the gen-UI cards inject (ticket 03: categorías /
// estaciones are referenced by id, not written). An ActionResult carries a
// Product with `category_id` / `station_id`; the cards resolve those to display
// names through this provided lookup, so no id→name map is threaded as props.
import type { InjectionKey } from "vue";

export interface CopilotRefs {
  categoryName: (id: string | null | undefined) => string;
  stationName: (id: string | null | undefined) => string;
}

export const CopilotRefsKey: InjectionKey<CopilotRefs> = Symbol("copilot-refs");

/** A neutral fallback so a card renders even outside a provider (e.g. in a probe). */
export const fallbackRefs: CopilotRefs = {
  categoryName: (id) => id ?? "—",
  stationName: (id) => id ?? "—",
};
