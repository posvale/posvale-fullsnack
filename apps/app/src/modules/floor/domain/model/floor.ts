// The floor read model — the Sala home's zones and tables and the pure rule that
// derives a table's state from the order left behind. Framework-free (no Vue):
// the `useServiceSession` view-model holds tables in a ref and calls through
// here, so the state-transition logic stays testable outside Vue. Distinct from
// the backoffice floor **designer** (which owns free x/y editing); here geometry
// is fixed seed data the terminal only reads.

/** A seating zone — the tabs across the top of the Sala plan. */
export interface Zone {
  id: string;
  name: string;
}

/** Table silhouette on the plan. */
export type TableShape = "square" | "rect" | "circle";

/** Service state, driving the table's coloring: libre / ocupada / cuenta pedida. */
export type TableState = "free" | "occupied" | "bill";

/** One product line the seed pre-fills an occupied table with: `{ id, q }`. */
export interface SeedLine {
  /** `Product.id` in the catalog. */
  id: string;
  /** Quantity. */
  q: number;
}

/**
 * A table on the floor plan. `x/y/w/h` are absolute pixels on the 40px grid the
 * proto positions against; `state` colors it; `since` is the human "45 min" the
 * occupied badge shows; `merged` flags a joined table ("unida"). Occupied/bill
 * tables carry a `seed` the session expands into OrderLines on load.
 */
export interface Table {
  code: string;
  /** Owning `Zone.id`. */
  zone: string;
  seats: number;
  shape: TableShape;
  x: number;
  y: number;
  w: number;
  h: number;
  state: TableState;
  /** Human elapsed label for the occupied/bill badge (e.g. "45 min"). */
  since?: string;
  /** Joined table — shows the "unida" tag. */
  merged?: boolean;
  /** Pre-filled lines for an occupied/bill table (expanded into an order on load). */
  seed?: SeedLine[];
}

/**
 * Re-derive a table's service state from the order left behind when the operator
 * returns to Sala — the proto's `backToSala` rule (floor-plan-sala.html:494): an
 * empty order frees the table and clears its timer; a first order on a free table
 * marks it occupied "ahora". A table already occupied/bill is unchanged, keeping
 * its running timer (only the tender's Cerrar mesa frees it). Pure — returns the
 * full `{ state, since }` to apply, so the caller can assign both unconditionally.
 */
export function deriveTableState(
  table: Pick<Table, "state" | "since">,
  orderLength: number,
): { state: TableState; since?: string } {
  if (orderLength === 0) return { state: "free", since: undefined };
  if (table.state === "free") return { state: "occupied", since: "ahora" };
  return { state: table.state, since: table.since };
}
