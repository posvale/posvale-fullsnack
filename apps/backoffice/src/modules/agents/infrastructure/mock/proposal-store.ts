// The mock proposal/run store + repository (schema-store pattern). Two reactive
// `CollectionStore`s — `runs` (per-agent history + agent self-audit) and
// `proposals` (lines embedded). Seeded with the ugly runs + terminal proposals so
// the surfaces validate live. One-line swap to a PB adapter at di/container.ts.
import type { ResultAsync } from "neverthrow";
import type { RepoError } from "../../../../shared/errors";
import { CollectionStore } from "../../../../infrastructure/mock/collection-store";
import type { Run, RunFields } from "../../domain/model/run";
import type { Proposal, ProposalFields } from "../../domain/model/proposal";
import type { ProposalRepository } from "../../domain/repositories/proposal-repository";
import { seedRuns, seedProposals } from "./seed/proposals";

export class MockProposalRepository implements ProposalRepository {
  private readonly runs = new CollectionStore<Run>("runs", seedRuns);
  private readonly proposals = new CollectionStore<Proposal>("proposals", seedProposals);

  listRuns(): ResultAsync<Run[], RepoError> {
    return this.runs.list();
  }

  createRun(input: RunFields): ResultAsync<Run, RepoError> {
    return this.runs.create(input);
  }

  updateRun(id: string, patch: Partial<RunFields>): ResultAsync<Run, RepoError> {
    return this.runs.update(id, patch);
  }

  listProposals(): ResultAsync<Proposal[], RepoError> {
    return this.proposals.list();
  }

  getProposal(id: string): ResultAsync<Proposal, RepoError> {
    return this.proposals.get(id);
  }

  createProposal(input: ProposalFields): ResultAsync<Proposal, RepoError> {
    return this.proposals.create(input);
  }

  saveProposal(id: string, fields: ProposalFields): ResultAsync<Proposal, RepoError> {
    return this.proposals.update(id, fields);
  }
}
