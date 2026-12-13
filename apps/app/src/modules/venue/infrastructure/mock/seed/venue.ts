import type { VenueSettings } from "../../../domain/model/venue";

/**
 * The seeded venue settings for UI-first mode — one venue, "Bar Lluna". The
 * breaking hour is 05:00 (`breakingMinutes` 300), refolding the hardcoded 05:00
 * the backoffice 86-revert used to carry (ticket 01). `requireOperator` ON,
 * standard float €100, blind count off, Z shown to the operator — sensible
 * defaults the backoffice config screens edit later.
 */
export const seedVenue: VenueSettings = {
  id: "v_lluna",
  name: "Bar Lluna",
  breakingMinutes: 300,
  requireOperator: true,
  blindCount: false,
  standardFloatCents: 10000,
  showZToOperator: true,
};
