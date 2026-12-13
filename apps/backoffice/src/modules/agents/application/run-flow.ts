// The "Run now" / mock-scheduler entry point (ticket 04 §5) — the ONE place that
// wires `compile` + the interpreter to di, over the MERGED agent context (catalog
// + almacén). The mocked scheduler is a thin driver over this same call. Builds
// the reference-name maps near-static from the seed (mirrors the copilot's
// id→name concern).
import { compile, type CompileError } from "../domain/compile";
import { interpret, type InterpretResult } from "./interpret";
import { buildAgentContext } from "./agent-wiring";
import { flowRepository, proposalRepository } from "../../../di/container";

const isoNow = (): string => new Date().toISOString();
const addDays = (iso: string, days: number): string =>
  new Date(new Date(iso).getTime() + days * 86_400_000).toISOString();

export type RunFlowError =
  | CompileError
  | { kind: "not_found"; message: string };

export type RunFlowOutcome =
  | { ok: true; result: InterpretResult }
  | { ok: false; error: RunFlowError };

/** Load → compile → interpret a flow against the mock. Errors as values. */
export async function runFlow(flowId: string): Promise<RunFlowOutcome> {
  const flowRes = await flowRepository.getFlow(flowId);
  if (flowRes.isErr()) {
    return { ok: false, error: { kind: "not_found", message: flowRes.error.message } };
  }
  const compiled = compile(flowRes.value);
  if (compiled.isErr()) {
    return { ok: false, error: compiled.error };
  }
  const result = await interpret(compiled.value, {
    ctx: buildAgentContext(),
    proposalRepo: proposalRepository,
    now: isoNow,
    addDays,
  });
  return { ok: true, result };
}
