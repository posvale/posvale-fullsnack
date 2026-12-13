// Presentational seller colours — FrontRest-style coloured seller buttons. Kept
// in the presentation layer, NOT the domain: this map is POS-only and must not
// invent a backoffice-owned field ([[pos-sells-backoffice-configures]]). The
// colour is derived deterministically from the operator id so the login grid
// tile and the topbar strip always agree without threading a value through.

const PALETTE = [
  "#b5642e", // terracotta
  "#2f6f8f", // steel blue
  "#6a7a2e", // olive
  "#8a5a9e", // plum
  "#2e8f6f", // teal
  "#a8474b", // brick
  "#4a6a8a", // slate
  "#7a6a2e", // ochre
];

/** A stable seller colour for an operator id (same everywhere it renders). */
export function operatorColor(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  }
  return PALETTE[hash % PALETTE.length] ?? PALETTE[0]!;
}

/** Two-letter avatar initials from a seller name. */
export function operatorInitials(name: string): string {
  return name.slice(0, 2).toUpperCase();
}
