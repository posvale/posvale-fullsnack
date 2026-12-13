// PocketBase assigns each record a 15-char lowercase-alphanumeric id and ISO
// timestamps. The mock mints both the same shape so ids/timestamps created
// in-session look like the real ones and the PocketBase adapter drops in without
// the UI noticing a format change. Seed rows use readable ids (`c_entrantes`,
// `p_1042`) — PocketBase accepts caller-supplied ids too, so that stays faithful.

const ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";

/** A PocketBase-shaped 15-char record id for rows created at runtime. */
export function generateId(): string {
  let id = "";
  for (let i = 0; i < 15; i++) {
    id += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
  }
  return id;
}

/** An ISO timestamp for the `created` / `updated` system fields. */
export function now(): string {
  return new Date().toISOString();
}
