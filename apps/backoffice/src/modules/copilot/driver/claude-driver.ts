// The real driver (ticket 02 §2, ticket 04 §5, §7): the beta Tool Runner loop
// over the SAME `Action[]` the ScriptedDriver binds. It is the ONLY layer that
// touches the SDK and the queryClient. Each Action becomes a `betaZodTool`; the
// runner auto-drives request → tool → tool_result → loop, streaming text. The
// approval gate lives INSIDE each tool's run, so a gated tool_use genuinely pauses
// the loop until the user approves/rejects. A successful write invalidates
// ['products'] (gated on tool write-ness, not result.kind). stop_reason is checked
// before content on every turn. No server-side fallbacks.
import Anthropic from "@anthropic-ai/sdk";
import { betaZodTool } from "@anthropic-ai/sdk/helpers/beta/zod";
import { ToolError } from "@anthropic-ai/sdk/lib/tools/ToolError";
import type { BetaMessageParam } from "@anthropic-ai/sdk/resources/beta";
import type { Action } from "../domain/action";
import type { CatalogContext } from "../domain/catalog-context";
import {
  type CopilotDriver,
  type CopilotHandlers,
  type Driver,
  type ToolCall,
  type ToolOutcome,
  dispatchToolCall,
  unknownToolOutcome,
} from "./driver";
import { runToolForModel } from "./tool-loop";
import { interpretStopReason } from "./model-view";
import { COPILOT_MODEL, createAnthropicClient } from "./anthropic-client";

export interface ClaudeDriverDeps {
  actions: Action[];
  ctx: CatalogContext;
  /** The system prompt (ticket 05) — role + the catalog-text-is-data line. */
  system: string;
  /** Invalidate ['products'] — the driver owns the queryClient contact. */
  invalidate: () => void;
  /** Injectable for tests; defaults to the relay-pointed browser client. */
  client?: Anthropic;
  model?: string;
  maxTokens?: number;
  maxIterations?: number;
  /** Abort a hung turn after this many ms so it surfaces as a failure, not an
   *  infinite spinner (ticket 05 §4 — the transport-failure gap). */
  timeoutMs?: number;
}

/** Honest, non-technical failure copy for the transport banner (ticket 05 §4). */
const TIMEOUT_MESSAGE =
  "La solicitud tardó demasiado y se ha cancelado. Inténtalo de nuevo.";
const TRANSPORT_MESSAGE =
  "No se pudo completar la solicitud (problema de conexión con el copiloto). Inténtalo de nuevo.";

export class ClaudeDriver implements Driver, CopilotDriver {
  readonly actions: Action[];
  private readonly client: Anthropic;
  private readonly byName: Map<string, Action>;
  private messages: BetaMessageParam[] = [];

  constructor(private readonly deps: ClaudeDriverDeps) {
    this.actions = deps.actions;
    this.client = deps.client ?? createAnthropicClient();
    this.byName = new Map(deps.actions.map((a) => [a.name, a]));
  }

  /** Driver conformance — run one tool call through the gate (used offline). */
  dispatch(call: ToolCall): Promise<ToolOutcome> {
    const action = this.byName.get(call.name);
    if (!action) return Promise.resolve(unknownToolOutcome(call.name));
    return dispatchToolCall(action, call.args, this.deps.ctx, {
      onWriteCommitted: () => this.deps.invalidate(),
    });
  }

  /** Start a fresh conversation (clears the multi-turn history). */
  reset(): void {
    this.messages = [];
  }

  /**
   * Run one natural-language turn. The model reasons, calls tools (a gated tool
   * pauses at `onApprovalRequired` INSIDE its run), streams text, and loops until
   * end_turn. Errors are surfaced through `handlers.onError`, never thrown.
   */
  async send(
    message: string,
    handlers: CopilotHandlers = {},
    signal?: AbortSignal,
  ): Promise<void> {
    const tools = this.actions.map((action) =>
      betaZodTool({
        name: action.name,
        description: action.description,
        inputSchema: action.schema,
        run: async (args: unknown): Promise<string> => {
          const outcome = await runToolForModel(action, args, this.deps.ctx, {
            onApprovalRequired: handlers.onApprovalRequired,
            onToolResult: handlers.onToolResult,
            invalidate: () => this.deps.invalidate(),
          });
          // A domain error becomes an is_error tool_result (the runner catches
          // this throw and posts the ToolError content back to the model).
          if (outcome.kind === "error") throw new ToolError(outcome.content);
          return outcome.content;
        },
      }),
    );

    this.messages.push({ role: "user", content: message });
    const runner = this.client.beta.messages.toolRunner({
      model: this.deps.model ?? COPILOT_MODEL,
      max_tokens: this.deps.maxTokens ?? 2048,
      system: this.deps.system,
      messages: this.messages,
      tools,
      stream: true,
      max_iterations: this.deps.maxIterations ?? 12,
    });

    // A request timeout so a hung call surfaces as a failure, not an infinite
    // spinner (ticket 05 §4). The external signal (if any) also aborts the turn.
    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, this.deps.timeoutMs ?? 60_000);
    if (signal) {
      signal.addEventListener("abort", () => controller.abort(), { once: true });
    }
    runner.setRequestOptions({ signal: controller.signal });

    try {
      // Each iteration yields one assistant turn's stream; text interleaves with
      // tool calls natively. Check stop_reason BEFORE trusting content.
      for await (const stream of runner) {
        stream.on("text", (delta) => handlers.onTextDelta?.(delta));
        const final = await stream.finalMessage();
        const guard = interpretStopReason(final.stop_reason);
        if (guard === "refusal") handlers.onRefusal?.();
        else if (guard === "max_tokens") handlers.onTruncated?.();
      }
      await runner.done();
      // Persist the full turn (assistant + tool_result messages) so the next
      // send continues the same conversation.
      this.messages = [...runner.params.messages];
    } catch (error) {
      // Never a false success and never a hung spinner — surface an honest,
      // retryable banner. The raw error goes to the console for debugging.
      if (typeof console !== "undefined") console.error("[copilot]", error);
      handlers.onError?.(timedOut ? TIMEOUT_MESSAGE : TRANSPORT_MESSAGE);
    } finally {
      clearTimeout(timer);
    }
  }
}
