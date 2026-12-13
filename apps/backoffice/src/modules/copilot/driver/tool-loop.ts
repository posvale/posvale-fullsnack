// The loop-facing tool run (ticket 04 §4-5, §7), pure and SDK-free. It routes one
// tool call through the shared gate/dispatch choke point, notifies the gen-UI, and
// returns the model-facing content tagged by outcome. The SDK glue (claude-driver)
// turns a `kind:'error'` into a thrown ToolError (an is_error tool_result); a
// declined gate becomes the neutral DECLINED_MESSAGE. Keeping this SDK-free is what
// makes the whole loop-facing behaviour unit-testable without a model.
import type { Action } from "../domain/action";
import type { CatalogContext } from "../domain/catalog-context";
import {
  dispatchToolCall,
  type OnApprovalRequired,
  type ToolOutcome,
} from "./driver";
import { serializeForModel, DECLINED_MESSAGE } from "./model-view";

export interface ToolRunHandlers {
  /** The approval gate, raised INSIDE run so the model loop genuinely pauses. */
  onApprovalRequired?: OnApprovalRequired;
  /** Surfaces every tool outcome to the gen-UI (renders the result card). */
  onToolResult?: (outcome: ToolOutcome) => void;
  /** Invalidate ['products'] after a successful write (ticket 04 §7). */
  invalidate?: () => void;
}

export type ModelToolResult =
  | { kind: "ok" | "declined"; content: string }
  | { kind: "error"; content: string };

/**
 * Run one tool for the model loop. Success → the compact JSON the model reads;
 * a rejected gate → the neutral decline message (no write happened); a domain
 * error → tagged `error` (the caller raises it as an is_error tool_result). The
 * gen-UI is notified with the FULL outcome regardless, so it can render the rich
 * card (product / list / preview / bulk-result / error) independent of the
 * compact model view.
 */
export async function runToolForModel(
  action: Action,
  args: unknown,
  ctx: CatalogContext,
  handlers: ToolRunHandlers = {},
): Promise<ModelToolResult> {
  const outcome = await dispatchToolCall(action, args, ctx, {
    onApprovalRequired: handlers.onApprovalRequired,
    onWriteCommitted: () => handlers.invalidate?.(),
  });
  handlers.onToolResult?.(outcome);
  if (outcome.isError) {
    return { kind: "error", content: serializeForModel(outcome.result) };
  }
  if (outcome.declined) {
    return { kind: "declined", content: DECLINED_MESSAGE };
  }
  return { kind: "ok", content: serializeForModel(outcome.result) };
}
