// The Aplicar engine (ticket 03) — decide-then-apply. Replays each APPROVED line's
// `action.run(effectiveArgs)`, re-validating against LIVE data first: a gated
// line re-`preview`s, so a hard-conflict (e.g. an insumo was deleted) surfaces as
// a failure that blocks THAT line, and a soft-drift (the resolved total moved
// since the proposal) is surfaced as a delta the human approves-anyway or rejects.
// A mid-batch failure commits the rest (partially_applied) — true transactional
// bulk is a documented handoff gap. `applied` is genuinely distinct from
// `approved`.
import { buildAgentContext, actionByName } from "./agent-wiring";
import { effectiveArgs, type Proposal } from "../domain/model/proposal";

export interface ApplyLineOutcome {
  lineId: string;
  status: "applied" | "failed" | "drift" | "skipped";
  failure?: string;
  /** Set when the re-resolved total moved (soft-drift) and wasn't pre-approved. */
  drift?: { was: number; now: number };
  applied_at?: string;
}

export interface ApplyResult {
  outcomes: ApplyLineOutcome[];
}

/**
 * Apply a proposal's approved lines. `driftApproved` = line ids the human already
 * OK'd despite a surfaced drift (so a re-run commits them). `nowIso` is injected
 * for deterministic stamping.
 */
export async function applyProposal(
  proposal: Proposal,
  driftApproved: Set<string>,
  nowIso: string,
): Promise<ApplyResult> {
  const ctx = buildAgentContext();
  const outcomes: ApplyLineOutcome[] = [];

  for (const line of proposal.lines) {
    if (line.applied_at) {
      outcomes.push({ lineId: line.id, status: "skipped", applied_at: line.applied_at });
      continue;
    }
    if (line.decision !== "approved") {
      outcomes.push({ lineId: line.id, status: "skipped" });
      continue;
    }
    const action = actionByName(line.action_name);
    if (!action) {
      outcomes.push({
        lineId: line.id,
        status: "failed",
        failure: `Acción desconocida «${line.action_name}».`,
      });
      continue;
    }
    const args = effectiveArgs(line);

    // Re-validate vs live data (gated lines carry a pure preview).
    if (action.needsApproval) {
      const pv = await action.preview(args, ctx);
      if (pv.isErr()) {
        // hard-conflict → block this line.
        outcomes.push({ lineId: line.id, status: "failed", failure: pv.error.message });
        continue;
      }
      if (
        pv.value.kind === "write-preview" &&
        line.total_cents != null &&
        pv.value.total_cents !== line.total_cents &&
        !driftApproved.has(line.id)
      ) {
        // soft-drift → surface the delta, hold the line.
        outcomes.push({
          lineId: line.id,
          status: "drift",
          drift: { was: line.total_cents, now: pv.value.total_cents },
        });
        continue;
      }
    }

    const res = await action.run(args, ctx);
    if (res.isErr()) {
      outcomes.push({ lineId: line.id, status: "failed", failure: res.error.message });
    } else {
      outcomes.push({ lineId: line.id, status: "applied", applied_at: nowIso });
    }
  }

  return { outcomes };
}
