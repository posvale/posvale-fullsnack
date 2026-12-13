// The single restaurant identity for the sidebar-header dropdown (wayfinder #28).
// "Locales" is retired to mono-local this effort, so the old multi-locale list +
// `activeLocalId` switching (mock/locales.ts) is gone — one identity is all the
// header label needs. Multi-local returns only as a future effort (out of scope
// on map #25). MOCK ONLY: there is no restaurant backend this effort.
export interface Restaurant {
  name: string;
  /** Zones / short summary shown under the name. */
  detail: string;
  /** Two-letter avatar badge. */
  initials: string;
}

export const restaurant: Restaurant = {
  name: "Bar Lluna",
  detail: "Planta baja · Terraza",
  initials: "BL",
};
