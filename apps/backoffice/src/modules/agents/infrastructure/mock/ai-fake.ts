// The scripted stand-in for the 🤖 node — the ONLY faked part of the engine (no
// unattended Anthropic loop without the server + key-wall = out of scope). It
// scripts the proto-08 story over the seeds: read low stock, group by proveedor,
// propose one PO per supplier. Its write tool-calls obey the IDENTICAL `preview`-
// only rule as the deterministic path, reached through the SAME registry-derived
// tool union `compile` resolved (07's confinement) — so the fake can only touch
// its granted tools and can never commit a write.
import type { Action } from "../../../copilot/domain/action";
import type { AgentContext } from "../../domain/agent-context";
import type { RunUsage } from "../../domain/model/run";
import type { Item } from "../../domain/model/item";
import type { WriteLineItem } from "../../application/interpret";

export interface AiFakeResult {
  status: "ok" | "refused";
  items: WriteLineItem[];
  note?: string;
  usage: RunUsage;
}

function findTool(
  tools: Action<AgentContext>[],
  name: string,
): Action<AgentContext> | undefined {
  return tools.find((t) => t.name === name);
}

/**
 * Run the scripted 🤖. Only the granted `tools` are reachable; a required tool
 * absent = the agent honestly reports it can't proceed (no proposal). Every
 * proposed write goes through the gated action's `preview`, never `run`.
 */
export async function runAiFake(
  tools: Action<AgentContext>[],
  ctx: AgentContext,
): Promise<AiFakeResult> {
  const usage: RunUsage = { input_tokens: 5200, output_tokens: 640, cost_cents: 12, iterations: 2 };
  const read = findTool(tools, "listLowStock");
  const write = findTool(tools, "createPurchaseOrder");
  if (!read || !write || write.needsApproval !== true) {
    return {
      status: "ok",
      items: [],
      note: "El agente no dispone de las capacidades necesarias para proponer compras.",
      usage,
    };
  }

  const lowRes = await read.run({}, ctx);
  if (lowRes.isErr()) {
    return { status: "ok", items: [], note: lowRes.error.message, usage };
  }
  const low = lowRes.value;
  const items: Item[] = low.kind === "records" ? [...low.items] : [];

  // Group low insumos by supplier (the agent's "reasoning", scripted).
  const groups = new Map<string, Item[]>();
  for (const it of items) {
    const key = String(it.supplier_id);
    (groups.get(key) ?? groups.set(key, []).get(key)!).push(it);
  }

  const lines: WriteLineItem[] = [];
  for (const [supplier_id, group] of groups) {
    const args = {
      supplier_id,
      lines: group.map((i) => ({ insumo_id: i.insumo_id, qty: i.order_qty })),
    };
    // PREVIEW only — never run (the same structural gate as the walker).
    const prev = await write.preview(args, ctx);
    if (prev.isErr()) continue;
    const r = prev.value;
    if (r.kind !== "write-preview") continue;
    lines.push({
      action_name: write.name,
      label: r.label,
      preview_lines: [...r.lines],
      total_cents: r.total_cents,
      args: r.args,
      needs_approval: true,
    });
  }

  return { status: "ok", items: lines, usage };
}
