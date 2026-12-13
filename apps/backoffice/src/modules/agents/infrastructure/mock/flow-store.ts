// The mock flows store + repository (schema-store pattern). The ONE `flows`
// collection; `nodes[]`/`edges[]` ride embedded. The discriminated node union is
// PARSED at this boundary via `flowSchema` on every read AND write — modelling the
// real PocketBase adapter, which parses the flat JSON it returns. `getFlow` hands
// back a fresh validated deep clone (the editor's working copy it mutates in place
// then persists whole-graph via `saveFlow`); `listFlows` reflects the live
// persisted set. No versioning — edited in place. One-line swap to a PB adapter at
// di/container.ts.
import { reactive } from "vue";
import { okAsync, errAsync, ResultAsync } from "neverthrow";
import {
  NotFoundError,
  ValidationError,
  type RepoError,
} from "../../../../shared/errors";
import { generateId } from "../../../../infrastructure/mock/ids";
import { flowSchema, type Flow } from "../../domain/model/flow";
import type { FlowInput, FlowRepository } from "../../domain/repositories/flow-repository";
import { seedFlows } from "./seed/flows";

/** Parse untrusted JSON into the typed `Flow` (the boundary). */
function parseFlow(raw: unknown): ResultAsync<Flow, RepoError> {
  const parsed = flowSchema.safeParse(raw);
  if (parsed.success) return okAsync(parsed.data);
  const issue = parsed.error.issues[0];
  const where = issue?.path.length ? `${issue.path.join(".")}: ` : "";
  return errAsync(
    new ValidationError(`Flujo no válido — ${where}${issue?.message ?? "estructura incorrecta"}.`),
  );
}

/** A JSON round-trip so a persisted flow shares no references with its working
 *  copy (what a real backend does across the wire). */
function clone(flow: Flow): unknown {
  return JSON.parse(JSON.stringify(flow));
}

/** Validate the plain-object seeds at load — a bad seed fails loudly. */
function seedValidated(): Flow[] {
  return seedFlows().map((raw) => {
    const parsed = flowSchema.safeParse(raw);
    if (!parsed.success) {
      throw new Error(`flow-store: invalid seed «${(raw as Flow).id}»: ${parsed.error.message}`);
    }
    return parsed.data;
  });
}

/** The live persisted flows (reactive so the list reflects saves). */
export const flowState = reactive<{ flows: Flow[] }>({ flows: seedValidated() });

/** Reset to the seeded flows (tests / a future editor ⟲). */
export function resetFlows(): void {
  flowState.flows = seedValidated();
}

export class MockFlowRepository implements FlowRepository {
  listFlows(): ResultAsync<Flow[], RepoError> {
    return okAsync([...flowState.flows]);
  }

  getFlow(id: string): ResultAsync<Flow, RepoError> {
    const found = flowState.flows.find((f) => f.id === id);
    if (!found) return errAsync(new NotFoundError("flows", id));
    // Re-parse a deep clone: the caller gets an independent working copy, and the
    // union crosses the boundary exactly as it would from a real backend.
    return parseFlow(clone(found));
  }

  createFlow(input: FlowInput): ResultAsync<Flow, RepoError> {
    return parseFlow({ ...input, id: generateId() }).map((flow) => {
      flowState.flows = [...flowState.flows, flow];
      return flow;
    });
  }

  saveFlow(id: string, flow: Flow): ResultAsync<Flow, RepoError> {
    const idx = flowState.flows.findIndex((f) => f.id === id);
    if (idx < 0) return errAsync(new NotFoundError("flows", id));
    // Whole-graph replace, re-validated at the boundary; force the id.
    return parseFlow(clone({ ...flow, id })).map((saved) => {
      const next = [...flowState.flows];
      next[idx] = saved;
      flowState.flows = next;
      return saved;
    });
  }

  deleteFlow(id: string): ResultAsync<boolean, RepoError> {
    if (!flowState.flows.some((f) => f.id === id)) {
      return errAsync(new NotFoundError("flows", id));
    }
    flowState.flows = flowState.flows.filter((f) => f.id !== id);
    return okAsync(true);
  }
}
