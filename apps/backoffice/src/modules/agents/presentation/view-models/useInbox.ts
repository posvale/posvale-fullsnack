// The proposal-inbox ViewModel (ticket 03) — decide-then-apply. Per-line
// approve/reject/edit, then one Aplicar replays the approved set and re-validates
// vs live data. Human decisions also write the audit seam (audit split by actor).
// Status is DERIVED; expired proposals drop from the active inbox.
import { computed, ref } from "vue";
import { proposalRepository, agentAuditRepository } from "../../../../di/container";
import { sessionUser } from "../../../../shell/mock/session";
import { applyProposal } from "../../application/apply-proposal";
import {
  deriveStatus,
  type LineDecision,
  type Proposal,
  type ProposalFields,
  type ProposalLine,
} from "../../domain/model/proposal";
import type { AuditDecision } from "../../domain/model/audit";

/** A surfaced soft-drift awaiting the human's approve-anyway / reject. */
export interface LineDrift {
  lineId: string;
  was: number;
  now: number;
}

export function useInbox() {
  const proposals = ref<Proposal[]>([]);
  const loading = ref(true);
  const error = ref<string | null>(null);
  const applying = ref<string | null>(null);
  /** proposal id → drifts to confirm after an Aplicar. */
  const drifts = ref<Record<string, LineDrift[]>>({});

  const now = (): string => new Date().toISOString();

  function statusOf(p: Proposal): Proposal["status"] {
    return deriveStatus({ lines: p.lines, expires_at: p.expires_at }, now());
  }

  const activeProposals = computed(() =>
    proposals.value.filter((p) => statusOf(p) === "pending"),
  );
  const historyProposals = computed(() =>
    proposals.value
      .filter((p) => statusOf(p) !== "pending")
      .sort((a, b) => b.created.localeCompare(a.created)),
  );

  async function load(): Promise<void> {
    loading.value = true;
    error.value = null;
    (await proposalRepository.listProposals()).match(
      (p) => {
        proposals.value = p;
      },
      (e) => {
        error.value = e.message;
      },
    );
    loading.value = false;
  }

  function toFields(p: Proposal): ProposalFields {
    return {
      run_id: p.run_id,
      flow_id: p.flow_id,
      flow_name: p.flow_name,
      title: p.title,
      rationale: p.rationale,
      status: p.status,
      expires_at: p.expires_at,
      lines: p.lines,
    };
  }

  async function audit(
    decision: AuditDecision,
    proposalId: string,
    lineId?: string,
    amountCents?: number,
  ): Promise<void> {
    await agentAuditRepository.record({
      actor: sessionUser.name,
      decision,
      proposal_id: proposalId,
      line_id: lineId,
      amount_cents: amountCents,
    });
  }

  /** Persist a proposal after mutating its lines, deriving its status. */
  async function save(p: Proposal): Promise<void> {
    const fields = toFields(p);
    fields.status = deriveStatus(fields, now());
    (await proposalRepository.saveProposal(p.id, fields)).match(
      () => void load(),
      (e) => {
        error.value = e.message;
      },
    );
  }

  async function setDecision(p: Proposal, line: ProposalLine, decision: LineDecision): Promise<void> {
    line.decision = decision;
    if (decision === "approved" || decision === "rejected") {
      await audit(decision === "approved" ? "approve" : "reject", p.id, line.id, line.total_cents);
    }
    await save(p);
  }

  /** Edit a line's structured args (never free text). `patch` re-projects the
   *  display lines + total to match. */
  async function editLine(
    p: Proposal,
    line: ProposalLine,
    editedArgs: Record<string, unknown>,
    previewLines: Array<Record<string, unknown>>,
    total: number,
  ): Promise<void> {
    line.edited_args = editedArgs;
    line.preview_lines = previewLines;
    line.total_cents = total;
    await audit("edit", p.id, line.id, total);
    await save(p);
  }

  /** Aplicar: replay the approved set, re-validating vs live data. */
  async function apply(p: Proposal, driftApproved: Set<string> = new Set()): Promise<void> {
    applying.value = p.id;
    const nowIso = now();
    const { outcomes } = await applyProposal(p, driftApproved, nowIso);
    const pending: LineDrift[] = [];
    let appliedAmount = 0;
    for (const o of outcomes) {
      const line = p.lines.find((l) => l.id === o.lineId);
      if (!line) continue;
      if (o.status === "applied") {
        line.applied_at = o.applied_at;
        line.failure = undefined;
        appliedAmount += line.total_cents ?? 0;
      } else if (o.status === "failed") {
        line.failure = o.failure;
      } else if (o.status === "drift" && o.drift) {
        pending.push({ lineId: o.lineId, was: o.drift.was, now: o.drift.now });
      }
    }
    drifts.value = { ...drifts.value, [p.id]: pending };
    if (appliedAmount > 0) await audit("apply", p.id, undefined, appliedAmount);
    await save(p);
    applying.value = null;
  }

  return {
    proposals,
    activeProposals,
    historyProposals,
    loading,
    error,
    applying,
    drifts,
    statusOf,
    load,
    setDecision,
    editLine,
    apply,
  };
}
