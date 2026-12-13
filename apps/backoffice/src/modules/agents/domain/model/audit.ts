// The human-decision audit seam (ticket 03/04 — "audit split by actor"). Agent
// acts self-audit into the `run` store; HUMAN proposal decisions (approve / reject
// / edit / apply) land here — the backoffice stand-in for the shipped
// `audit_events` spine (the frontoffice's append-only operator timeline). We wire
// the SEAM, not a screen: no audit UI this build; the real unified timeline is
// backend-handoff. Framework-free.
import type { SystemFields } from "../../../../infrastructure/mock/collection-store";

export const AUDIT_DECISIONS = ["approve", "reject", "edit", "apply"] as const;
export type AuditDecision = (typeof AUDIT_DECISIONS)[number];

/** The fields an emitter provides; system fields (`created` = the stamp) added on write. */
export interface AgentAuditInput {
  /** The operator who made the call (mock: the session user). */
  actor: string;
  decision: AuditDecision;
  proposal_id: string;
  line_id?: string;
  /** Money touched, for the "risky acts" lens (integer cents). */
  amount_cents?: number;
  note?: string;
}

/** A persisted human-decision audit event. */
export interface AgentAuditEvent extends AgentAuditInput, SystemFields {
  collectionName: "agent_audit_events";
}
