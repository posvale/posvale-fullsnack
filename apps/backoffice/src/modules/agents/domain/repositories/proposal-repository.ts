import type { ResultAsync } from "neverthrow";
import type { RepoError } from "../../../../shared/errors";
import type { Run, RunFields } from "../model/run";
import type { Proposal, ProposalFields } from "../model/proposal";

/**
 * The proposal/run repository CONTRACT (ticket 03) — the three collections `run` /
 * `proposal` / `proposal_line` (lines embedded in the proposal). The (mock)
 * scheduler / "Run now" writes runs + proposals; the inbox reads and, on triage +
 * Aplicar, saves the whole proposal back. PB-shaped `ResultAsync`; one-line
 * adapter swap at di/container.ts.
 */
export interface ProposalRepository {
  // runs (the per-agent history + agent self-audit)
  listRuns(): ResultAsync<Run[], RepoError>;
  createRun(input: RunFields): ResultAsync<Run, RepoError>;
  /** Link a run to the proposals it emitted (set once, after they persist). */
  updateRun(id: string, patch: Partial<RunFields>): ResultAsync<Run, RepoError>;

  // proposals (lines embedded)
  listProposals(): ResultAsync<Proposal[], RepoError>;
  getProposal(id: string): ResultAsync<Proposal, RepoError>;
  createProposal(input: ProposalFields): ResultAsync<Proposal, RepoError>;
  /** Whole-proposal replace after triage / Aplicar (decisions + derived status). */
  saveProposal(id: string, fields: ProposalFields): ResultAsync<Proposal, RepoError>;
}
