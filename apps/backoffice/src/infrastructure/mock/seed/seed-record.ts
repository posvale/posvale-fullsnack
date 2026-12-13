// Seed rows are written as real persisted records — fields plus the system
// fields PocketBase stamps — so the seeded shape is byte-for-byte what the app
// reads back after a create. `seedRecord` adds the system fields around a
// field object, keeping the seed files to just the meaningful columns. The
// timestamp is a fixed constant (not `Date.now()`) so seeds are deterministic.

const SEED_TS = "2026-07-20T09:00:00.000Z";

export function seedRecord<F, N extends string>(
  collectionName: N,
  id: string,
  fields: F,
): F & {
  id: string;
  created: string;
  updated: string;
  collectionId: string;
  collectionName: N;
} {
  return {
    ...fields,
    id,
    created: SEED_TS,
    updated: SEED_TS,
    collectionId: collectionName,
    collectionName,
  };
}
