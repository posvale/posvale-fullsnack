# apps/server: Go + PocketBase

The backend binary. It embeds the built Vue SPA and serves it alongside
PocketBase's REST API and admin UI, and it runs as the Tauri desktop app's sidecar.

## Layout

```
main.go            PocketBase app + sidecar contract + SPA serving wiring
web/embed.go       //go:embed all:dist  ->  Dist(), HasIndex()
web/dist/          embedded SPA bundle (gitignored; .gitkeep keeps embed compilable)
migrations/        PocketBase schema + demo seed migrations
```

The SPA source is `apps/app` (Vue 3 + Vite). The build pipeline syncs
`apps/app/dist` into `web/dist/` before `go build`
(`tooling/scripts/sync-web-dist.mjs`). When no bundle has been synced, the server boots
in **API-only dev mode** (only the `.gitkeep` placeholder is embedded, so
`web.HasIndex()` is false) and Vite serves the UI.

## Build it

From the repo root, `pnpm build` produces the self-host binary: it builds the SPA, then
runs this package's `build` (sync + `go build`) in that order (enforced by
`turbo.json`'s `server#build` -> `app#build` edge):

```bash
pnpm build                       # -> apps/server/bin/server (embeds the SPA)
# or just this package:
pnpm --filter server build
```

The build is `tooling/scripts/build-server.mjs`: sync `apps/app/dist` into
`web/dist/`, then `CGO_ENABLED=0 go build` a static binary into `bin/`. Run it
directly to serve the embedded SPA + API:

```bash
pnpm build && ./bin/server
```

Launched with a pipe on stdin (as the Tauri sidecar is), the server prints a
machine-readable handshake as its first stdout line (`{"port":<n>,"ready":true}`)
and serves on that port. Launched any other way (a terminal, systemd, docker) it
serves on the `--http` address (default `127.0.0.1:8090`).

- `/`, `/contacts/42`, any client route -> `index.html` (SPA fallback), `no-cache`
- `/assets/*` -> hashed bundle files, `Cache-Control: immutable`; **404 on miss**
  (never masked by index.html, so a stale hash can't white-screen the app)
- `/api/*`, `/_/` -> PocketBase REST + admin UI (win by ServeMux specificity)
- `/api/health` -> PocketBase built-in; the sidecar readiness gate

## Design decisions

- **PocketBase serving = `apis.Static` on `OnServe`.** PocketBase ships an SPA static
  handler; it is wired on the `ServeEvent.Router` catch-all, so no hand-rolled file
  server is needed.
- **Fixed port.** A venue runs one server, so LAN terminals need a stable address and
  Tauri grants IPC to a known origin. The port is the PocketBase `--http` address.
- **Two routes, not one.** A dedicated `/assets/*` route with `indexFallback=false`
  (404 on miss + immutable cache), separate from the `/{path...}` app route with
  `indexFallback=true` (index.html + no-cache).
- **`base: '/'`** in Vite (absolute asset URLs) is correct for root-origin serving and
  deep-route fallback.
- **Dev/prod toggle = presence of an embedded bundle** (`web.HasIndex()`). No build
  tags: placeholder-only dist -> API-only dev mode (Vite serves the UI); real bundle ->
  serve embedded.
- **Default command is `serve`**, so the bare sidecar launch (no args) starts the
  server instead of printing help.

## Known warts

- PocketBase's own startup banner prints the configured addr, not the real port. It is
  cosmetic: the handshake carries the true port.

## Tests

```bash
cd apps/server && go vet ./... && go test ./...
```
