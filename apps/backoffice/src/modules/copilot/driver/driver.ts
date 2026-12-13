// The Driver seam (ticket 02) — the ONLY layer that touches Claude, the SDK, and
// (later) the queryClient. Actions are framework-free; the driver runs the loop,
// enforces the approval gate, and invalidates the catalog on a write. This file
// holds the shared contract + the ONE gate/dispatch choke point both the
// ScriptedDriver (offline double) and the ClaudeDriver (real) route every tool
// call through, so they behave identically around approval, errors, and writes.
import type { Action, ActionResult } from "../domain/action";
import { toToolError } from "../domain/action";
import type { CatalogContext } from "../domain/catalog-context";

export type ApprovalDecision = "approve" | "reject";

/** What the gate shows the user for a pending gated tool: the resolved effect. */
export interface ApprovalRequest {
  name: string;
  preview: ActionResult; // always a `bulk-preview`
}

/** The gate callback — resolves to approve (run) or reject ('user declined'). */
export type OnApprovalRequired = (req: ApprovalRequest) => Promise<ApprovalDecision>;

/** One tool invocation: the model's (or a script's) chosen tool + raw args. */
export interface ToolCall {
  name: string;
  args: unknown;
}

/** The outcome of running one tool call through the gate/dispatch choke point. */
export interface ToolOutcome {
  name: string;
  /** The ActionResult — `kind:'error'` on failure; the `bulk-preview` when declined. */
  result: ActionResult;
  isError: boolean;
  /** Set when a gated tool was rejected at the gate (no write happened). */
  declined?: boolean;
}

/**
 * Write-ness is a property of the TOOL, not the result (ticket 04 §7):
 * `listProducts` is the sole read tool and can return `kind:'product'` for a
 * by-id detail, so keying invalidation off the result discriminant would
 * spuriously fire on reads. Gate it on the name instead.
 */
export const READ_TOOL_NAMES: ReadonlySet<string> = new Set(["listProducts"]);
export function isWriteTool(name: string): boolean {
  return !READ_TOOL_NAMES.has(name);
}

/** The terminal outcome for a call naming a tool outside the registry — the
 *  confinement floor (ticket 05 §3). Shared so every driver reports it identically. */
export function unknownToolOutcome(name: string): ToolOutcome {
  return {
    name,
    result: {
      kind: "error",
      error: {
        kind: "not_found",
        message: `Herramienta desconocida: ${name}`,
        retryable: false,
      },
    },
    isError: true,
  };
}

export interface DispatchOptions {
  /** Raised for a gated tool before its `run`; omitted ⇒ auto-approve (probes). */
  onApprovalRequired?: OnApprovalRequired;
  /**
   * Invoked after a SUCCESSFUL write (ticket 04 §7) — the ClaudeDriver wires this
   * to `queryClient.invalidateQueries(['products'])`. It is also the named audit
   * choke point (ticket 04 §9): every committed write passes through here.
   */
  onWriteCommitted?: (name: string, result: ActionResult) => void;
}

/**
 * Run one tool call through the gate. Gated tools produce their pure `preview`
 * first, raise the gate, and only `run` on approve; a reject returns the preview
 * flagged `declined` (the caller turns that into a 'user declined' tool_result).
 * A domain `RepoError` becomes a `kind:'error'` outcome (`isError`); a successful
 * write fires the invalidation/audit hook. `action` is already resolved by name.
 */
export async function dispatchToolCall(
  action: Action,
  args: unknown,
  ctx: CatalogContext,
  opts: DispatchOptions = {},
): Promise<ToolOutcome> {
  if (action.needsApproval) {
    const previewed = await action.preview(args, ctx);
    if (previewed.isErr()) {
      return {
        name: action.name,
        result: { kind: "error", error: toToolError(previewed.error) },
        isError: true,
      };
    }
    const decision = opts.onApprovalRequired
      ? await opts.onApprovalRequired({ name: action.name, preview: previewed.value })
      : "approve";
    if (decision === "reject") {
      return { name: action.name, result: previewed.value, isError: false, declined: true };
    }
  }

  const ran = await action.run(args, ctx);
  if (ran.isErr()) {
    return {
      name: action.name,
      result: { kind: "error", error: toToolError(ran.error) },
      isError: true,
    };
  }
  if (isWriteTool(action.name)) opts.onWriteCommitted?.(action.name, ran.value);
  return { name: action.name, result: ran.value, isError: false };
}

/**
 * The shared driver surface: the bound `Action[]` and the single-tool `dispatch`
 * that routes through the gate. Concrete drivers own their own loop on top —
 * ScriptedDriver replays a script, ClaudeDriver runs the streaming model loop.
 */
export interface Driver {
  readonly actions: Action[];
  dispatch(call: ToolCall): Promise<ToolOutcome>;
}

/**
 * The callbacks a turn drives (ticket 05). SDK-free, so the view-model
 * (useCopilot) and BOTH drivers share one contract: text deltas stream, each tool
 * outcome surfaces to the gen-UI, a gated tool_use raises the gate, and the three
 * loop-level failure signals (refusal · truncation · transport) are reported.
 */
export interface CopilotHandlers {
  onTextDelta?: (delta: string) => void;
  onToolResult?: (outcome: ToolOutcome) => void;
  onApprovalRequired?: OnApprovalRequired;
  onRefusal?: () => void;
  onTruncated?: () => void;
  onError?: (message: string) => void;
}

/**
 * The natural-language turn surface the copilot view-model talks to — implemented
 * by ClaudeDriver (real model loop) and by ScriptedDriver (offline demo double),
 * so the panel binds either without change.
 */
export interface CopilotDriver {
  send(message: string, handlers?: CopilotHandlers, signal?: AbortSignal): Promise<void>;
  reset(): void;
}
