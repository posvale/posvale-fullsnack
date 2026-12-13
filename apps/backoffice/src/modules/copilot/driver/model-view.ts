// The model-facing projection of an ActionResult (ticket 04 §3) + the stop_reason
// guard (ticket 02 §6). Pure and SDK-free: the driver serializes this to the
// compact JSON that becomes the model's `tool_result`, keeping the token cost of
// feeding a result back low (the gen-UI renders the RICH result separately from
// the full ActionResult — the model only needs enough to reason and continue).
import type { Product } from "../../products/domain/model/product";
import type { ActionResult } from "../domain/action";

/** The essential product fields the model needs — not the whole record. */
function productBrief(p: Product): Record<string, unknown> {
  return {
    id: p.id,
    name: p.name,
    price_cents: p.price_cents,
    category_id: p.category_id,
    station_id: p.station_id,
    course: p.course,
    visible_in_pos: p.visible_in_pos,
    eighty_sixed_until: p.eighty_sixed_until,
  };
}

/** Project an ActionResult to the compact, JSON-able shape the model reads. */
export function compactForModel(result: ActionResult): Record<string, unknown> {
  switch (result.kind) {
    case "product":
      return { kind: "product", product: productBrief(result.product) };
    case "product-list":
      return {
        kind: "product-list",
        count: result.products.length,
        products: result.products.map(productBrief),
        filter: result.filter,
      };
    case "bulk-preview":
      return {
        kind: "bulk-preview",
        op: result.op,
        count: result.rows.length,
        rows: result.rows,
      };
    case "bulk-result":
      return {
        kind: "bulk-result",
        op: result.op,
        affected: result.affected,
        rows: result.rows,
      };
    // Domain-neutral results (Almacén exemplar etc.). The interactive copilot
    // never dispatches these — they surface only through the agents-platform
    // interpreter — but the projection stays total.
    case "records":
      return {
        kind: "records",
        recordKind: result.recordKind,
        count: result.items.length,
        items: result.items,
      };
    case "write-preview":
      return {
        kind: "write-preview",
        label: result.label,
        count: result.lines.length,
        lines: result.lines,
        total_cents: result.total_cents,
      };
    case "write-result":
      return { kind: "write-result", label: result.label, record: result.record };
    case "error":
      return { kind: "error", error: result.error };
  }
}

/** The `tool_result` content string the model sees for a result. */
export function serializeForModel(result: ActionResult): string {
  return JSON.stringify(compactForModel(result));
}

/**
 * What the model is told when the user rejects a gated op at the gate (ticket 02
 * §3 / 05 §4). Neutral, factual, and clear that nothing changed — so the model
 * narrates the decline without re-attempting.
 */
export const DECLINED_MESSAGE =
  "El usuario canceló la operación. No se ha realizado ningún cambio.";

/** The mandatory `stop_reason` guard (ticket 02 §6). */
export type StopGuard = "ok" | "refusal" | "max_tokens";

/**
 * Classify a turn's `stop_reason` BEFORE reading its content. `refusal` (HTTP
 * 200, not an exception) → surface a neutral can't-help, never crash on
 * `content[0]`; `max_tokens` → flag truncation. Everything else is normal.
 */
export function interpretStopReason(reason: string | null | undefined): StopGuard {
  if (reason === "refusal") return "refusal";
  if (reason === "max_tokens") return "max_tokens";
  return "ok";
}
