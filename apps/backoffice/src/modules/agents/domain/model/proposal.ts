// The proposal object model (ticket 03) — a run emits 0..N proposals; each is a
// bundle of lines a human triages (approve/reject/edit) then applies. A
// `proposal_line` IS a persisted `bulk-preview`: it carries its OWN resolved
// `args` (never re-reads the flow), a display projection, and — repurposing the
// shipped `needsApproval` — a default `decision`. `proposal.status` is DERIVED
// from its lines + the Aplicar outcome. Framework-free; PocketBase snake_case.
import type { SystemFields } from "../../../../infrastructure/mock/collection-store";

/** A proposal's derived lifecycle (ticket 03). */
export const PROPOSAL_STATUSES = [
  "pending",
  "applied",
  "partially_applied",
  "rejected",
  "expired",
] as const;
export type ProposalStatus = (typeof PROPOSAL_STATUSES)[number];

/** The per-line human decision. Defaults from `needs_approval`. */
export const LINE_DECISIONS = ["pending", "approved", "rejected"] as const;
export type LineDecision = (typeof LINE_DECISIONS)[number];

/** Global fallback expiry when a `proponer` step sets none (ticket 03). */
export const DEFAULT_EXPIRY_DAYS = 7;

/**
 * One proposal line = a persisted `bulk-preview`. `args` is the RESOLVED args the
 * gated action's `preview` produced (unit costs baked in) — Aplicar replays
 * `run(effectiveArgs)` with it, never re-reading the flow. `edited_args` is a
 * structured within-schema edit only (never free text). `applied_at`/`failure`
 * are the post-Aplicar outcome.
 */
export interface ProposalLine {
  id: string;
  action_name: string;
  /** Short human label, e.g. "Pedido a Distribución Muestra". */
  label: string;
  /** The resolved effect rows shown in the inbox (the bulk-preview projection). */
  preview_lines: Array<Record<string, unknown>>;
  total_cents?: number;
  /** The resolved args `run` replays. */
  args: Record<string, unknown>;
  /** `needsApproval` repurposed as the line's default decision source. */
  needs_approval: boolean;
  decision: LineDecision;
  /** Structured, within-schema edit only. */
  edited_args?: Record<string, unknown>;
  applied_at?: string;
  failure?: string;
}

/** The editable columns of a proposal (`lines` embedded). */
export interface ProposalFields {
  run_id: string;
  flow_id: string;
  flow_name: string;
  title: string;
  rationale: string;
  status: ProposalStatus;
  expires_at: string;
  lines: ProposalLine[];
}

/** A persisted proposal: fields plus PocketBase system fields. */
export interface Proposal extends ProposalFields, SystemFields {
  collectionName: "proposals";
}

// ---- pure derivations ------------------------------------------------------

/** A line's default decision from its `needs_approval` (ticket 03): money/bulk →
 *  `pending`, everything else lands pre-approved. */
export function defaultDecision(needsApproval: boolean): LineDecision {
  return needsApproval ? "pending" : "approved";
}

/** The args Aplicar replays for a line — the edit if present, else the original. */
export function effectiveArgs(line: ProposalLine): Record<string, unknown> {
  return line.edited_args ?? line.args;
}

/** Has any Aplicar touched this proposal yet (any line applied or failed)? */
function applyAttempted(lines: ProposalLine[]): boolean {
  return lines.some((l) => l.applied_at != null || l.failure != null);
}

/**
 * Derive a proposal's status from its lines + expiry (ticket 03). Pre-Aplicar:
 * `pending`, or `rejected` if every line is rejected, or `expired` if lapsed. Post-
 * Aplicar: `applied` (approved set all committed), or `partially_applied` (a
 * mid-batch failure left some committed, some not). Once applied, expiry is moot.
 */
export function deriveStatus(
  fields: Pick<ProposalFields, "lines" | "expires_at">,
  nowIso: string,
): ProposalStatus {
  const { lines } = fields;
  if (applyAttempted(lines)) {
    const applied = lines.filter((l) => l.applied_at != null).length;
    const failed = lines.filter((l) => l.failure != null).length;
    if (applied > 0 && failed === 0) return "applied";
    return "partially_applied"; // any failure alongside/without commits
  }
  if (lines.length > 0 && lines.every((l) => l.decision === "rejected")) {
    return "rejected";
  }
  if (fields.expires_at <= nowIso) return "expired";
  return "pending";
}

/** Active in the inbox ⟺ still awaiting/eligible for Aplicar (not terminal). */
export function isActiveInInbox(status: ProposalStatus): boolean {
  return status === "pending";
}
