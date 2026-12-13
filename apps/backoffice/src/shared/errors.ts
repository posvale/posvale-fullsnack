// The backoffice error taxonomy, surfaced as neverthrow `Result` values rather
// than thrown exceptions — the standing convention for both Posvale SPAs (see
// FRONTEND-ARCHITECTURE.md). Infrastructure maps transport /
// PocketBase failures into these before they cross into the domain, so the
// presentation layer pattern-matches on a closed set of typed errors instead of
// catching. Mirrors the Go domain's explicit `error` returns.

export type RepoErrorKind = "not_found" | "validation" | "conflict" | "unknown";

/** Base error for the repository seam. Carries a machine-readable `kind`. */
export class RepoError extends Error {
  readonly kind: RepoErrorKind;

  constructor(kind: RepoErrorKind, message: string) {
    super(message);
    this.name = "RepoError";
    this.kind = kind;
  }
}

/** A record was requested by id but does not exist in its collection. */
export class NotFoundError extends RepoError {
  constructor(collection: string, id: string) {
    super("not_found", `No existe el registro «${id}» en «${collection}».`);
    this.name = "NotFoundError";
  }
}

/** A write was rejected by a domain rule (negative price, empty name, …). */
export class ValidationError extends RepoError {
  constructor(message: string) {
    super("validation", message);
    this.name = "ValidationError";
  }
}

/** A write conflicts with live state (e.g. deleting a table mid-service). */
export class ConflictError extends RepoError {
  constructor(message: string) {
    super("conflict", message);
    this.name = "ConflictError";
  }
}
