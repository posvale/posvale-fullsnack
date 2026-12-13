// The offline Driver double (ticket 02 §7) — no SDK, no API key. It binds the SAME
// `Action[]` the real ClaudeDriver does and routes every call through the SAME
// gate/dispatch choke point, so the whole tool surface + the approval gate are
// exercisable before/without any model. `runScript` replays an explicit script
// (the T3 probe entry); `send` is a deterministic phrase→action interpreter that
// makes the copilot panel fully drivable offline (a token-free demo mode) — it
// covers the hero beats, not free-text intent, which is the real ClaudeDriver.
import type { Action } from "../domain/action";
import type { CatalogContext } from "../domain/catalog-context";
import {
  dispatchToolCall,
  unknownToolOutcome,
  type CopilotDriver,
  type CopilotHandlers,
  type DispatchOptions,
  type Driver,
  type ToolCall,
  type ToolOutcome,
} from "./driver";

/** Lowercase + strip accents so "postres" matches "Postres". */
function norm(s: string): string {
  return s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
}

export class ScriptedDriver implements Driver, CopilotDriver {
  private readonly byName: Map<string, Action>;

  constructor(
    readonly actions: Action[],
    private readonly ctx: CatalogContext,
    private readonly opts: DispatchOptions = {},
  ) {
    this.byName = new Map(actions.map((a) => [a.name, a]));
  }

  /** Run one tool call through the gate — an unknown tool is a terminal error. */
  async dispatch(call: ToolCall): Promise<ToolOutcome> {
    const action = this.byName.get(call.name);
    if (!action) return unknownToolOutcome(call.name);
    return dispatchToolCall(action, call.args, this.ctx, this.opts);
  }

  /** Replay a script of tool calls in order (the offline probe/test entry). */
  async runScript(calls: ToolCall[]): Promise<ToolOutcome[]> {
    const outcomes: ToolOutcome[] = [];
    for (const call of calls) {
      outcomes.push(await this.dispatch(call));
    }
    return outcomes;
  }

  /** Offline demo has no multi-turn state to reset. */
  reset(): void {}

  /**
   * Drive one turn offline: stream a canned assistant line, then run the
   * interpreted tool call(s) through the SAME gate/dispatch as the real driver
   * (so the gate + invalidation + gen-UI callbacks all fire). Deterministic
   * phrase → action; free-text intent is the ClaudeDriver's job.
   */
  async send(message: string, handlers: CopilotHandlers = {}): Promise<void> {
    const plan = await this.interpret(message);
    await streamText(plan.text, handlers.onTextDelta);
    for (const call of plan.calls) {
      const outcome = await dispatchToolCall(this.byName.get(call.name)!, call.args, this.ctx, {
        onApprovalRequired: handlers.onApprovalRequired,
        onWriteCommitted: this.opts.onWriteCommitted,
      });
      handlers.onToolResult?.(outcome);
    }
  }

  private async interpret(message: string): Promise<{ text: string; calls: ToolCall[] }> {
    const m = norm(message);
    const catByName = new Map(
      [...this.ctx.categoryNames].map(([id, name]) => [norm(name), id]),
    );
    const catalog = (await this.ctx.getAll()).match(
      (v) => v,
      () => [],
    );
    const firstCategory = [...this.ctx.categoryNames.keys()][0] ?? "";

    if (/croquet/.test(m)) {
      return {
        text: "Voy a crear las Croquetas de jamón en Entrantes, 8,50 €.",
        calls: [
          {
            name: "createProduct",
            args: {
              name: "Croquetas de jamón",
              price_cents: 850,
              tax_rate: 10,
              category_id: catByName.get("entrantes") ?? firstCategory,
              course: "first",
            },
          },
        ],
      };
    }
    if (/86/.test(m) && /(postre|dessert)/.test(m)) {
      return {
        text: "Voy a marcar como 86 todos los postres — revisa y confirma.",
        calls: [{ name: "bulkEightySix", args: { selector: { course: "dessert" } } }],
      };
    }
    if (/(sub|rais|increment|\+)/.test(m) && /%/.test(m) && /(bebida|drink)/.test(m)) {
      const pct = Number(/(\d+)\s*%/.exec(m)?.[1] ?? 10);
      return {
        text: `Voy a subir un ${pct} % todas las bebidas, redondeando cada precio a ,95. Revisa el detalle y confirma.`,
        calls: [
          {
            name: "bulkReprice",
            args: {
              selector: { category_id: catByName.get("bebidas") },
              change: { op: "increase_pct", amount: pct, round: "end_95" },
            },
          },
        ],
      };
    }
    if (/86/.test(m)) {
      const hit = catalog.find((p) => m.includes(norm(p.name).split(" ")[0] ?? "\0"));
      if (hit) {
        return {
          text: `Marco «${hit.name}» como 86.`,
          calls: [{ name: "eightySixProduct", args: { id: hit.id } }],
        };
      }
    }
    return {
      text: "Aquí tienes el catálogo actual:",
      calls: [{ name: "listProducts", args: {} }],
    };
  }
}

/** Emit `text` in a few chunks so the panel shows a live-typing stream offline. */
async function streamText(
  text: string,
  onDelta: ((d: string) => void) | undefined,
): Promise<void> {
  if (!onDelta) return;
  const words = text.split(" ");
  for (let i = 0; i < words.length; i += 3) {
    onDelta(words.slice(i, i + 3).join(" ") + (i + 3 < words.length ? " " : ""));
    await new Promise((r) => setTimeout(r, 60));
  }
}
