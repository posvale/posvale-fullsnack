// The mock's id + timestamp helpers. `generateId` now lives in the dependency-free
// `shared/` layer (so the domain can mint merge nonces / temp ids without reaching
// into infrastructure); this module re-exports it alongside `now()` so the
// existing mock call sites (`import { generateId, now } from ".../ids"`) are
// unchanged. Seed rows use readable ids (`c_entrantes`, `p_1042`) — PocketBase
// accepts caller-supplied ids too, so that stays faithful.
export { generateId } from "../../shared/id";

/** An ISO timestamp for the `created` / `updated` system fields. */
export function now(): string {
  return new Date().toISOString();
}
