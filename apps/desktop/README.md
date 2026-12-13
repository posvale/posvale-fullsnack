# apps/desktop: Tauri shell

The desktop app for Posvale. It bundles the Go + PocketBase server (`apps/server`) as a
Tauri sidecar. At launch the Rust side spawns the sidecar, reads its port from the
stdout handshake, waits for `/api/health`, and points the window at the served origin.
The only frontend bundled here is a small loading screen shown before that navigation.

```bash
pnpm --filter desktop tauri dev   # dev loop: webview on the Vite dev origin (HMR)
pnpm bundle                       # installers for the host platform (builds the sidecar first)
```

You need the Rust toolchain and your platform's
[Tauri system dependencies](https://tauri.app/start/prerequisites/). See the root
[README](../../README.md) for the full build pipeline.
