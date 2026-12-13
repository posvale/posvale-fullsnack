// The edge envelope + the predicate shape (node model 09). Data flows between
// nodes as a `{kind, items[]}` envelope of STRUCTURED records only (no scalars, no
// free text). Predicates are a field/op/value builder — NO expression language and
// NO node→node field remapping (both deferred). Framework-free; zod so the shape
// is single-sourced and parseable at the repo boundary.
import { z } from "zod/v4";

/** The closed set of predicate operators the filtro/condición builder offers. */
export const PREDICATE_OPS = [
  "eq",
  "neq",
  "lt",
  "lte",
  "gt",
  "gte",
  "contains",
] as const;
export type PredicateOp = (typeof PREDICATE_OPS)[number];

/** A single field/op/value test over one record's field. */
export const predicateSchema = z.object({
  field: z.string(),
  op: z.enum(PREDICATE_OPS),
  value: z.unknown(),
});
export type Predicate = z.infer<typeof predicateSchema>;

/** One record on an edge — a flat bag of fields (an insumo view, a product, …). */
export type Item = Record<string, unknown>;

/** The envelope that rides an edge: a typed `kind` + its structured records. This
 *  is runtime data (never persisted), so it stays a plain type, not a schema. */
export interface Envelope {
  kind: string;
  items: Item[];
}

/**
 * Evaluate a predicate over one record — pure, total, deterministic. Numeric
 * comparisons require both sides numeric; `contains` requires both strings;
 * anything ill-typed is simply `false` (no throw), so a malformed predicate can
 * never crash a run.
 */
export function evaluatePredicate(item: Item, predicate: Predicate): boolean {
  const a = item[predicate.field];
  const b = predicate.value;
  switch (predicate.op) {
    case "eq":
      return a === b;
    case "neq":
      return a !== b;
    case "lt":
      return typeof a === "number" && typeof b === "number" && a < b;
    case "lte":
      return typeof a === "number" && typeof b === "number" && a <= b;
    case "gt":
      return typeof a === "number" && typeof b === "number" && a > b;
    case "gte":
      return typeof a === "number" && typeof b === "number" && a >= b;
    case "contains":
      return typeof a === "string" && typeof b === "string" && a.includes(b);
  }
}
