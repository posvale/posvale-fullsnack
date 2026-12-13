import type { ResultAsync } from "neverthrow";
import type { RepoError } from "../../../../shared/errors";
import type { Flow } from "../model/flow";

/** A new flow before persistence mints its id. */
export type FlowInput = Omit<Flow, "id">;

/**
 * The flows repository CONTRACT (ticket 04) — ONE `flows` collection, coarse
 * whole-graph ops (a sub-flow is a `flows` row with `kind:'subflow'`). `saveFlow`
 * replaces the entire graph (no per-node CRUD, no versioning). Every fallible op
 * is a `ResultAsync`; the discriminated node union is PARSED at this boundary (the
 * mock validates via `flowSchema`, the future PocketBase adapter parses the flat
 * JSON it returns). Swapping the adapter is a one-line change at di/container.ts.
 */
export interface FlowRepository {
  listFlows(): ResultAsync<Flow[], RepoError>;
  getFlow(id: string): ResultAsync<Flow, RepoError>;
  createFlow(input: FlowInput): ResultAsync<Flow, RepoError>;
  saveFlow(id: string, flow: Flow): ResultAsync<Flow, RepoError>;
  deleteFlow(id: string): ResultAsync<boolean, RepoError>;
}
