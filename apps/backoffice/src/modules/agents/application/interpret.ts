// The REAL deterministic interpreter (ticket 04 §5, node model 09). It walks a
// compiled `Runnable` from its root, threading a `{kind, items[]}` envelope along
// each edge: `filtro`/`condición` evaluate real predicates; `condición` routes to
// the matching output port (N-way + default); `bucle` iterates (per group);
// a `capability read` node calls the action's `run` LIVE; a `capability write`
// node calls `preview` — NEVER `run` (the walker has no run-path for a write =
// the structural gate); `salida(emit:'proposal')` IS the `proponer` step — it
// packages the inbound write line-items into ONE proposal (run + proposal +
// proposal_line). 0..N proposals fall out naturally. Only the 🤖 node is faked.
import type { ActionResult } from "../../copilot/domain/action";
import { generateId } from "../../../infrastructure/mock/ids";
import type { Runnable } from "../domain/compile";
import { isWrite } from "../domain/registry/capability-registry";
import { DEFAULT_PORT, OUT_PORT } from "../domain/model/flow";
import { evaluatePredicate, type Envelope, type Item } from "../domain/model/item";
import {
  DEFAULT_EXPIRY_DAYS,
  defaultDecision,
  deriveStatus,
  type Proposal,
  type ProposalFields,
  type ProposalLine,
} from "../domain/model/proposal";
import type { Run, RunStatus, RunUsage } from "../domain/model/run";
import type { AgentContext } from "../domain/agent-context";
import type { ProposalRepository } from "../domain/repositories/proposal-repository";
import { runAiFake } from "../infrastructure/mock/ai-fake";

/** One resolved write effect on an edge — a proposal line before it is persisted. */
export interface WriteLineItem {
  action_name: string;
  label: string;
  preview_lines: Array<Record<string, unknown>>;
  total_cents?: number;
  args: Record<string, unknown>;
  needs_approval: boolean;
}

/** Injected side-effect deps (kept out of the pure model, deterministic clock). */
export interface InterpretDeps {
  ctx: AgentContext;
  proposalRepo: ProposalRepository;
  /** ISO "now" — injected so runs are deterministic/testable. */
  now: () => string;
  /** ISO now + N days (proposal expiry). */
  addDays: (iso: string, days: number) => string;
}

export interface InterpretResult {
  run: Run;
  proposals: Proposal[];
}

/** A walk-halting failure carrying the run outcome it implies. */
class WalkError extends Error {
  constructor(
    message: string,
    readonly status: RunStatus,
  ) {
    super(message);
  }
}

/** Project an action result into the envelope that rides the outgoing edge. */
function resultToEnvelope(result: ActionResult): Envelope {
  switch (result.kind) {
    case "records":
      return { kind: result.recordKind, items: [...result.items] };
    case "product-list":
      return { kind: "product", items: result.products as unknown as Item[] };
    case "product":
      return { kind: "product", items: [result.product as unknown as Item] };
    case "write-result":
      return { kind: "write-result", items: [result.record] };
    default:
      return { kind: result.kind, items: [] };
  }
}

/** Split an envelope into iteration envelopes — one per group (or per item). */
function iterations(env: Envelope, groupBy?: string): Envelope[] {
  if (!groupBy) return env.items.map((item) => ({ kind: env.kind, items: [item] }));
  const groups = new Map<string, Item[]>();
  for (const item of env.items) {
    const key = String(item[groupBy]);
    const bucket = groups.get(key) ?? [];
    if (bucket.length === 0) groups.set(key, bucket);
    bucket.push(item);
  }
  return [...groups.values()].map((items) => ({ kind: env.kind, items }));
}

export async function interpret(
  runnable: Runnable,
  deps: InterpretDeps,
): Promise<InterpretResult> {
  const { flow } = runnable;
  const startedAt = deps.now();
  const proposalDrafts: ProposalFields[] = [];
  const usage: RunUsage = { input_tokens: 0, output_tokens: 0, cost_cents: 0, iterations: 0 };
  let status: RunStatus = "ok";
  let note: string | undefined;

  const addUsage = (u: RunUsage): void => {
    usage.input_tokens = (usage.input_tokens ?? 0) + (u.input_tokens ?? 0);
    usage.output_tokens = (usage.output_tokens ?? 0) + (u.output_tokens ?? 0);
    usage.cost_cents = (usage.cost_cents ?? 0) + (u.cost_cents ?? 0);
    usage.iterations = (usage.iterations ?? 0) + (u.iterations ?? 0);
  };

  /** Fan an envelope out along a node's edges on one output port. */
  const emit = async (nodeId: string, port: string, env: Envelope): Promise<void> => {
    for (const edge of runnable.outEdges.get(nodeId) ?? []) {
      if (edge.fromPort === port) await walk(edge.to, env);
    }
  };

  async function walk(nodeId: string, inbound: Envelope): Promise<void> {
    const node = runnable.nodesById.get(nodeId);
    if (!node) return;
    switch (node.type) {
      case "trigger":
      case "input": {
        // Kick off with a single "tick" — the first read ignores it.
        await emit(nodeId, OUT_PORT, { kind: "tick", items: [{}] });
        return;
      }
      case "filtro": {
        const kept = inbound.items.filter((it) => evaluatePredicate(it, node.predicate));
        await emit(nodeId, OUT_PORT, { kind: inbound.kind, items: kept });
        return;
      }
      case "condicion": {
        // First-match-wins N-way switch; unmatched fall to the default port.
        const byPort = new Map<string, Item[]>();
        for (const item of inbound.items) {
          const hit = node.cases.find((c) => evaluatePredicate(item, c.predicate));
          const port = hit?.port ?? DEFAULT_PORT;
          const bucket = byPort.get(port) ?? [];
          if (bucket.length === 0) byPort.set(port, bucket);
          bucket.push(item);
        }
        for (const [port, items] of byPort) {
          await emit(nodeId, port, { kind: inbound.kind, items });
        }
        return;
      }
      case "bucle": {
        const parts = iterations(inbound, node.groupBy);
        usage.iterations = (usage.iterations ?? 0) + parts.length;
        for (const part of parts) await emit(nodeId, OUT_PORT, part);
        return;
      }
      case "capability": {
        const entry = runnable.bundleFor.get(nodeId);
        if (!entry) throw new WalkError(`Capacidad sin resolver «${nodeId}».`, "failed");
        if (node.access === "read") {
          const action = entry.actions[0];
          if (!action) throw new WalkError(`«${entry.label}» no tiene acciones.`, "failed");
          const res = await action.run(node.params ?? {}, deps.ctx);
          if (res.isErr()) throw new WalkError(res.error.message, "failed");
          await emit(nodeId, OUT_PORT, resultToEnvelope(res.value));
          return;
        }
        // WRITE: preview only — there is NO run path here (the gate).
        const writeAction = entry.actions.find(isWrite);
        if (!writeAction || writeAction.needsApproval !== true) {
          throw new WalkError(`«${entry.label}» no es una escritura confirmable.`, "failed");
        }
        const args = entry.buildWriteArgs
          ? entry.buildWriteArgs(inbound)
          : (node.params ?? null);
        if (args == null) return; // empty group → nothing to propose
        const res = await writeAction.preview(args, deps.ctx);
        if (res.isErr()) throw new WalkError(res.error.message, "failed");
        if (res.value.kind !== "write-preview") return;
        const line: WriteLineItem = {
          action_name: writeAction.name,
          label: res.value.label,
          preview_lines: [...res.value.lines],
          total_cents: res.value.total_cents,
          args: res.value.args,
          needs_approval: true,
        };
        await emit(nodeId, OUT_PORT, { kind: "write-preview", items: [line as unknown as Item] });
        return;
      }
      case "ia": {
        const tools = runnable.toolsFor.get(nodeId) ?? [];
        const result = await runAiFake(tools, deps.ctx);
        addUsage(result.usage);
        if (result.status === "refused") {
          status = "refused";
          note = result.note;
          return;
        }
        if (result.note && result.items.length === 0) note = result.note;
        const items = result.items as unknown as Item[];
        await emit(nodeId, OUT_PORT, { kind: "write-preview", items });
        return;
      }
      case "salida": {
        if (node.emit !== "proposal") return; // notifications are fog
        const writeLines = inbound.items as unknown as WriteLineItem[];
        if (writeLines.length === 0) return; // nothing to propose
        const lines: ProposalLine[] = writeLines.map((w) => ({
          id: `pl_${generateId()}`,
          action_name: w.action_name,
          label: w.label,
          preview_lines: w.preview_lines,
          total_cents: w.total_cents,
          args: w.args,
          needs_approval: w.needs_approval,
          decision: defaultDecision(w.needs_approval),
        }));
        const nowIso = deps.now();
        const expires_at = node.expires_at ?? deps.addDays(nowIso, DEFAULT_EXPIRY_DAYS);
        const first = lines[0];
        const title =
          lines.length === 1 && first ? first.label : `Propuestas · ${flow.name}`;
        proposalDrafts.push({
          run_id: "",
          flow_id: flow.id,
          flow_name: flow.name,
          title,
          rationale: flow.description,
          status: deriveStatus({ lines, expires_at }, nowIso),
          expires_at,
          lines,
        });
        return;
      }
      case "subflow":
      case "output":
        // Sub-flow inline execution + structural output are fog (T6 shows a
        // subflow as an opaque node); a run never reaches these in the exemplar.
        return;
      default: {
        // Compile-time exhaustiveness: a new node type must be handled above.
        const exhaustive: never = node;
        return exhaustive;
      }
    }
  }

  try {
    await walk(runnable.rootId, { kind: "tick", items: [{}] });
  } catch (e) {
    if (e instanceof WalkError) {
      status = e.status;
      note = e.message;
    } else {
      status = "failed";
      note = e instanceof Error ? e.message : "Error desconocido.";
    }
  }

  const finishedAt = deps.now();
  // Persist run first (so proposals can reference it), then link both ways.
  const runRes = await deps.proposalRepo.createRun({
    flow_id: flow.id,
    flow_name: flow.name,
    status,
    started_at: startedAt,
    finished_at: finishedAt,
    usage,
    note,
    proposal_ids: [],
  });
  if (runRes.isErr()) {
    // Persistence failed — surface a non-persisted failed run as a VALUE rather
    // than throwing (errors-as-values; the real backend owns durable persistence).
    const stamp = deps.now();
    const fallback: Run = {
      id: `run_${generateId()}`,
      created: stamp,
      updated: stamp,
      collectionId: "runs",
      collectionName: "runs",
      flow_id: flow.id,
      flow_name: flow.name,
      status: "failed",
      started_at: startedAt,
      finished_at: finishedAt,
      usage,
      note: runRes.error.message,
      proposal_ids: [],
    };
    return { run: fallback, proposals: [] };
  }
  const run = runRes.value;

  const proposals: Proposal[] = [];
  for (const draft of proposalDrafts) {
    const pRes = await deps.proposalRepo.createProposal({ ...draft, run_id: run.id });
    if (pRes.isOk()) proposals.push(pRes.value);
  }

  if (proposals.length > 0) {
    const linked = await deps.proposalRepo.updateRun(run.id, {
      proposal_ids: proposals.map((p) => p.id),
    });
    return { run: linked.isOk() ? linked.value : run, proposals };
  }
  return { run, proposals };
}
