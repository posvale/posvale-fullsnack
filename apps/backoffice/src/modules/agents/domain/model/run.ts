// The `run` model (ticket 03 + 07) — the per-agent run history, and the agent's
// self-audit (audit split by actor: agent acts land here, human decisions land on
// the audit_events spine). `status` is the honest outcome model: never a false
// success, never a hung state. `usage`/timestamps are backend-stamped in
// production (the mock stamps them). Framework-free; PocketBase snake_case.
import type { SystemFields } from "../../../../infrastructure/mock/collection-store";

/** The closed outcome set (ticket 07). Only `ok` is a clean success; every other
 *  value surfaces a specific failure/limit so the UI can render it truthfully. */
export const RUN_STATUSES = [
  "ok",
  "failed",
  "incomplete",
  "refused",
  "over_budget",
  "timeout",
] as const;
export type RunStatus = (typeof RUN_STATUSES)[number];

/** Resource usage for a run (real budget/limit enforcement is backend-handoff). */
export interface RunUsage {
  input_tokens?: number;
  output_tokens?: number;
  cost_cents?: number;
  iterations?: number;
}

/** The editable columns of a run. */
export interface RunFields {
  flow_id: string;
  /** Denormalised for the history list (flows are edited in place, no snapshot). */
  flow_name: string;
  status: RunStatus;
  started_at: string;
  finished_at: string;
  usage: RunUsage;
  /** A short human explanation for the ugly outcomes (refusal/limit reason). */
  note?: string;
  /** Proposals this run emitted (0..N). */
  proposal_ids: string[];
}

/** A persisted run: fields plus PocketBase system fields. */
export interface Run extends RunFields, SystemFields {
  collectionName: "runs";
}

/** Clean success ⟺ `ok`. Everything else is a truthful failure/limit outcome. */
export function isCleanRun(status: RunStatus): boolean {
  return status === "ok";
}
