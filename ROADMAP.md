# Roadmap

Where Posvale is going, up to 1.0.0. Each version links to its GitHub milestone, which lists
the deliverables and when the version counts as done. The apps are at 0.1.0 and run on seeded
in-memory data (see Status in the README).

## What 1.0 means

A venue can run a real service on it:

- data that persists and survives upgrades, with backup and restore;
- operators who sign in, and a server with no unauthenticated route;
- printing, several terminals in sync, and card payments recorded from an external terminal;
- invoices that meet the Spanish rules that apply;
- signed installers and a stable `/pos/v1` API and schema, with a migration policy;
- a pilot venue that has run it for several weeks.

## Versions

| Version | Theme |
|---|---|
| [0.2.0](https://github.com/posvale/posvale-fullsnack/milestone/1) | **Real backend.** POS collections in PocketBase, the adapters wired in, domain tests for money, tax and tender |
| [0.3.0](https://github.com/posvale/posvale-fullsnack/milestone/2) | **Secure and self-hostable.** Operator auth, access rules, the backoffice served by the binary, a production copilot proxy |
| [0.4.0](https://github.com/posvale/posvale-fullsnack/milestone/3) | **Service-ready.** Printing, multi-terminal sync, backup and restore, behaviour when the server drops |
| [0.5.0](https://github.com/posvale/posvale-fullsnack/milestone/4) | **Fiscal compliance (Spain).** The applicable regime confirmed with an accountant, compliant invoices and records |
| [0.6.0](https://github.com/posvale/posvale-fullsnack/milestone/5) | **Release pipeline.** Tagged releases with server binaries and signed installers, an updater, an end-to-end smoke test |
| [1.0.0](https://github.com/posvale/posvale-fullsnack/milestone/6) | **Stable.** An OpenAPI spec and migration policy, install and operator guides, a pilot venue |

The roadmap changes as the project does; the milestones are the source of truth for what is in
each version.
