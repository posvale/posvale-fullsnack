<div align="center">

# Posvale

**A point of sale for restaurants and bars: a touch front office, an admin backoffice with an AI copilot, and one Go binary that also runs as a desktop app.**

Waiters take orders on a floor plan, send them to the kitchen, discount and tender them, and count
the till. Managers design the floor and the sell screen, manage the menu, and can ask a Claude
copilot to do bulk catalog changes, with an explicit confirmation before anything touches the data.

[![ci](https://github.com/posvale/posvale-fullsnack/actions/workflows/ci.yml/badge.svg)](https://github.com/posvale/posvale-fullsnack/actions/workflows/ci.yml)
[![License: AGPL-3.0](https://img.shields.io/badge/license-AGPL--3.0-blue)](LICENSE)
![Vue 3](https://img.shields.io/badge/vue-3-42b883)
![Go + PocketBase](https://img.shields.io/badge/go-PocketBase-00ADD8)
![Tauri 2](https://img.shields.io/badge/tauri-2-FFC131)
![status: pre-1.0](https://img.shields.io/badge/status-pre--1.0-yellow)

<img alt="The Posvale sell screen in dark mode: table M2 with an order in progress (croquettes, octopus, wine, prawns, peppers, water), the Principales category open with an 86 badge on a sold-out dish, and the order panel showing the tax breakdown, the total and the pay button" src="docs/screenshots/pos-sell-dark.png" width="800">

</div>

> [!NOTE]
> Posvale is early. Both web apps are UI-first: they run on seeded, in-memory data, and the
> Go + PocketBase server still carries the starter schema (see [Status](#status)). It is a
> real, working front end and a real build pipeline, not yet a deployable POS. The UI is in
> Spanish.

## Why Posvale

- **One codebase, three ways to run it.** The same source builds a self-host binary (a Go
  server with the SPA embedded), desktop installers (Tauri bundling that binary as a sidecar)
  and a docs site.
- **A front office made for touch.** Floor plan with zones and tables (including joined
  tables), a sell screen with category rail and product tiles, modifiers, rounds sent to the
  kitchen, split and tender sheets, held sales, and a light and a dark theme.
- **Risky acts are gated and audited.** Seller login with PIN or direct entry, a supervisor
  gate for discounts, reason-first discounts, an append-only audit log stamped with the
  business day, and a cash session with movements and a Z count.
- **Admin tools that edit the real model.** A products list and sheet, a floor designer with
  drag, resize and rotate, and a sell-screen designer that lays out a fixed set of zones for
  desktop and mobile, plus a schema editor for collections.
- **A copilot with a seatbelt.** A Claude-powered assistant in the backoffice reads the
  catalog and proposes changes. Price changes and bulk edits render as a confirmation card with
  the before and after, and nothing is applied until you approve. Writes go through the same
  rule-bearing use cases the UI uses.
- **Clean architecture on the front.** Both SPAs split domain, infrastructure, presentation
  and a single composition root, so moving a feature from the mock to the real backend is a
  one-line change. See [FRONTEND-ARCHITECTURE.md](FRONTEND-ARCHITECTURE.md).

## A tour

| | |
| --- | --- |
| <img alt="The front office floor plan in dark mode: the ground-floor zone with eleven tables, some free, some occupied with their running total and time, one waiting for the bill and one joined table, and a status bar with the table counts" src="docs/screenshots/pos-floor-dark.png"> **Floor plan**: tables by zone with their state, running total and time open | <img alt="The seller login in dark mode: a grid of sellers with their level, and a numeric keypad for the password" src="docs/screenshots/pos-login-dark.png"> **Seller login**: a grid of sellers, with a keypad for those who need a password |
| <img alt="The backoffice products screen in dark mode: a table of products with category, price, tax rate, station, course and state, category filter pills and a new product button" src="docs/screenshots/backoffice-products-dark.png"> **Products**: the catalog with category, price, tax, kitchen station, course and visibility | <img alt="The backoffice floor designer in dark mode: a grid canvas with eleven tables in square, rectangular and round shapes, and the zone settings on the right" src="docs/screenshots/backoffice-floor-designer-dark.png"> **Floor designer**: place, resize and rotate tables on a grid, and set the zone's price list and default lines |
| <img alt="The backoffice sell-screen designer in dark mode: a list of the fixed screen zones on the left, a live preview of the sell screen in the middle, and the properties of the central product grid on the right" src="docs/screenshots/backoffice-screen-designer-dark.png"> **Sell-screen designer**: arrange the zones of the sell screen and set the grid, tile size and what a tile shows | <img alt="The copilot slide-over in dark mode: the request to raise all drinks by 10 percent, and a confirmation card listing three products with their old and new prices, with Cancel and Change price buttons" src="docs/screenshots/backoffice-copilot-dark.png"> **Copilot**: a bulk price change shown as a before and after card, applied only when you confirm (this capture uses the offline scripted driver) |

All screenshots show the seeded demo venue "Bar Lluna". The data is fictional.

## Quick start

You need Node 22 or newer, [pnpm](https://pnpm.io) 9 and Go (the version in
[`apps/server/go.mod`](apps/server/go.mod)). The desktop app also needs the Rust toolchain and
your platform's [Tauri system dependencies](https://tauri.app/start/prerequisites/).

```sh
git clone https://github.com/posvale/posvale-fullsnack.git
cd posvale-fullsnack
pnpm install
```

### Front office and server

```sh
pnpm dev
```

This starts PocketBase on `127.0.0.1:8090` and the front office SPA with HMR on
`127.0.0.1:5173`, which proxies `/api` and the PocketBase admin UI (`/_/`) to the server. Open
<http://127.0.0.1:5173/> and pick a seller: Cris and Eva sign in directly, Ana is a supervisor
with PIN `1234` (all demo data). Tap a table to open its sell screen.

The front office runs on mock data, so to work on the UI alone you can skip the server:
`pnpm --filter app dev`.

### Backoffice

```sh
pnpm --filter backoffice dev
```

Open <http://127.0.0.1:5174/backoffice/>. To use the live copilot, export your own Anthropic
API key before starting it. A dev-only relay holds the key on the server side of the Vite dev
server, so it never reaches the browser bundle:

```sh
ANTHROPIC_API_KEY=... pnpm --filter backoffice dev
```

Without a key you can still try the copilot offline: open
<http://127.0.0.1:5174/backoffice/productos?copilot=demo> and press `⌘J` (or `Ctrl+J`).

### Self-host binary

```sh
pnpm build                 # SPA first, then the Go server with the SPA embedded
./apps/server/bin/server   # serves the front office and the PocketBase API
```

The binary is static (`CGO_ENABLED=0`). Launched from a terminal it serves on
`127.0.0.1:8090` by default; the PocketBase `--http` flag changes the address. `pnpm build`
also builds the backoffice, the desktop frontend and the docs site.

### Desktop app

```sh
pnpm bundle                       # installers for the host platform, in apps/desktop/src-tauri/target/release/bundle/
pnpm --filter desktop tauri dev   # dev loop: the webview loads the Vite dev origin
```

`pnpm release` runs `build` and `bundle` in order. To build the sidecar for other platforms,
pass target triples (CGO is off, so cross-compiling is just `GOOS` and `GOARCH`, with no C
toolchain):

```sh
# from apps/desktop
POSVALE_TARGETS="x86_64-unknown-linux-gnu,aarch64-apple-darwin,x86_64-pc-windows-msvc" pnpm sidecars
```

The supported triples are listed in [`tooling/scripts/lib.mjs`](tooling/scripts/lib.mjs).

## How it works

The load-bearing invariant is that both the self-host binary and the desktop sidecar embed the
SPA, and `//go:embed` can only reach files inside `apps/server/web/dist`. So the pipeline is
strictly ordered, SPA before server and server before desktop, and `turbo.json` enforces it:

```
apps/app  (vite build)                     ->  apps/app/dist
   |  sync-web-dist.mjs copies dist in
   v
apps/server/web/dist  (embed dir)
   |  go build (CGO off, static)
   v
apps/server/bin/server                     <-  the self-host deployable
   |  build-sidecar.mjs cross-compiles per triple and renames to Tauri's
   |  server-<triple>[.exe]
   v
apps/desktop/src-tauri/binaries/           ->  tauri build  ->  desktop installers

apps/docs  (vitepress build)               ->  docs site   (independent)
```

The orchestration scripts live in [`tooling/scripts/`](tooling/scripts): `sync-web-dist.mjs`
(step 1), `build-server.mjs` (step 2), `build-sidecar.mjs` (step 3) and shared helpers in
`lib.mjs`. Each server script re-runs the SPA sync itself, so it is also correct when invoked
alone.

The server package compiles even before the SPA exists: `apps/server/web/dist` ships a
committed `.gitkeep` placeholder, and the server detects an empty bundle and serves the API
only (Vite serves the UI in dev). Once a real `index.html` is embedded, it serves the SPA with
an index fallback, immutable caching for hashed assets and a 404 on a missing asset.

The server picks its port by run mode. Launched with a pipe on stdin, it is the Tauri
sidecar: it prints a `{"port":<n>,"ready":true}` handshake on stdout, answers
`/api/health`, and exits when stdin closes so a dead parent never orphans it. Otherwise (dev,
self-host) it serves on the fixed `--http` address. The Tauri shell spawns the sidecar, waits
for the health check, then points its window at the served origin. See
[`apps/server/README.md`](apps/server/README.md) for the details.

`pnpm dev` ties the two dev processes together: if either PocketBase or Vite exits, or you
press Ctrl-C, both are torn down, with no orphan left on port 8090.

## Project layout

| Path | What it is |
| --- | --- |
| [`apps/app`](apps/app) | Front office: the Vue 3 + Vite touch SPA (floor, service, order, cash, operators, audit, venue). Its `dist` is embedded into the server |
| [`apps/backoffice`](apps/backoffice) | Admin SPA, served under `/backoffice/`: products, tariffs, floor designer, sell-screen designer, schema editor, shifts, agent flows, and the copilot in `src/modules/copilot` |
| [`apps/server`](apps/server) | Go + PocketBase server. Embeds the front office SPA and is also the desktop sidecar |
| [`apps/desktop`](apps/desktop) | Tauri 2 shell that bundles the server as a cross-compiled sidecar |
| [`apps/docs`](apps/docs) | VitePress documentation site |
| [`packages/ui`](packages/ui) | `@repo/ui`: the shared design tokens and the Nuxt UI theme |
| [`packages/eslint-config`](packages/eslint-config), [`packages/typescript-config`](packages/typescript-config) | Shared lint and TypeScript config |
| [`tooling/scripts`](tooling/scripts) | The build pipeline and the `pnpm dev` runner |
| [`FRONTEND-ARCHITECTURE.md`](FRONTEND-ARCHITECTURE.md) | The clean architecture + MVVM layout both SPAs follow |
| [`FRONTEND-COMPONENT-ARCHITECTURE.md`](FRONTEND-COMPONENT-ARCHITECTURE.md) | How screens use Nuxt UI v4 and the brand tokens |

Both SPAs are Vue 3 with TypeScript, [Nuxt UI](https://ui.nuxt.com) v4 on Tailwind CSS v4 (as a
Vite plugin, with no Nuxt runtime), and `neverthrow` for typed errors.

## Testing

```sh
pnpm lint
pnpm check-types
pnpm test                                    # build-pipeline unit tests (node --test)
cd apps/server && go vet ./... && go test ./...
pnpm build                                   # the full pipeline
```

[CI](.github/workflows/ci.yml) runs lint, type checks and tests on Node 22 and 24, `go vet` and
`go test` for the server, and the full build. The test suite is small today: it covers the
build-pipeline helpers and the server's sidecar logic. The front ends are checked by the
linter and the type checker, and were validated visually.

## Status

Pre-1.0 and moving; the path to 1.0 is in [ROADMAP.md](ROADMAP.md). What is true today:

- Both SPAs run on seeded in-memory repositories (one venue, a small catalog, a three-zone floor plan, six
  sellers). Switching a feature to PocketBase is a one-line change in the app's
  `src/di/container.ts`, but those adapters are not written yet.
- The PocketBase server carries the starter schema (users, contacts) and a demo seed, not the
  POS collections.
- The server embeds the front office only. The backoffice runs from its own Vite dev server or
  build and is not served by the Go binary yet.
- The copilot talks to the Anthropic API through a dev-only relay. There is no production
  proxy yet, so do not expose the backoffice dev server on a network.
- Printing, payments providers, authentication against the server and sync between terminals
  are not built.
- The UI strings are Spanish and the tax model is Spanish IVA (0, 4, 10 and 21 %).

## Contributing

Posvale is a personal project. Issues are welcome: bug reports, feature requests and
questions. [AGENTS.md](AGENTS.md) lists the checks to run before a change.

## License

Copyright (C) 2026 Marcos Juan.

Posvale is free software under the [GNU Affero General Public License v3.0](LICENSE) (AGPL-3.0-only):
you can use, study, modify and share it, and if you run a modified version as a network service
you must offer its source to the users of that service.

## Acknowledgements

Built on [Vue](https://vuejs.org), [Vite](https://vite.dev), [Nuxt UI](https://ui.nuxt.com),
[Tailwind CSS](https://tailwindcss.com), [PocketBase](https://pocketbase.io),
[Tauri](https://tauri.app), [Turborepo](https://turborepo.dev), [VitePress](https://vitepress.dev),
[neverthrow](https://github.com/supermacro/neverthrow) and [Zod](https://zod.dev). The copilot
uses [Claude](https://www.anthropic.com/claude).
