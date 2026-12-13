// Package migrations holds this server's PocketBase schema and seed migrations.
//
// Each migration is a Go file that calls m.Register(up, down) in its init(); the
// blank import of this package in main.go pulls them all in, and PocketBase runs
// any pending ones automatically at the start of `serve` (wayfinder #10 wired
// that auto-apply).
//
// Migrations, applied in filename order on boot:
//
//   - 1784160000_init_users.go     — the `users` auth scaffold: PocketBase's
//     built-in users collection augmented with a role select and the #9
//     superusers-only lockdown.
//   - 1784160001_init_contacts.go  — the flat pure-CRUD `contacts` collection
//     (#2), fields + unique email index + the authoritative admin-gated delete
//     rule (#9).
//   - 1784160002_seed_demo.go      — idempotent boot seed: a dev _superusers
//     entry (so /_/ is reachable first-run, replacing the installer #10
//     disabled), two demo users, and five sample contacts.
//
// The two init_* schema files are EMITTED by `uaikit generate` from the schema
// (app.yaml / modules/contacts/schema.yaml) — they are the committed golden
// reference the generator reproduces byte-for-byte (wayfinder #24, ADR-0002).
// Do not hand-edit them; change the schema and regenerate. The seed is
// hand-authored (the generator emits schema, not data) and renumbered to run
// after the generated schema.
package migrations
