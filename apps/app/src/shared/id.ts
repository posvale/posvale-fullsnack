// Framework-free id minting, in the dependency-free `shared/` layer so the domain
// can use it without reaching into infrastructure. PocketBase assigns each record
// a 15-char lowercase-alphanumeric id; the mock mints the same shape so ids
// created in-session look like the real ones and the PocketBase adapter drops in
// without the UI noticing a format change. The mock's `infrastructure/mock/ids`
// re-exports this alongside its `now()` timestamp helper.

const ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";

/** A PocketBase-shaped 15-char record id for rows/nonces created at runtime. */
export function generateId(): string {
  let id = "";
  for (let i = 0; i < 15; i++) {
    id += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
  }
  return id;
}
