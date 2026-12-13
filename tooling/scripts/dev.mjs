// The local dev workflow — `pnpm dev` (wayfinder #10).
//
// One command brings the app up locally against a live PocketBase:
//   - PocketBase: `go run .` on a FIXED port (127.0.0.1:8090), migrations
//     auto-applied on boot. Serves API-only in dev (no embedded bundle), so the
//     UI comes from Vite.
//   - Vite: HMR dev server on 127.0.0.1:5173, proxying /api + SSE realtime + /_
//     to PocketBase (see apps/app/vite.config.ts).
//
// The two lifecycles are tied together: if EITHER process exits (crash, or you
// stop one), the other is torn down too; Ctrl-C (SIGINT) / SIGTERM stops both.
// No orphaned PocketBase left holding port 8090.
//
// Each child runs in its OWN process group (detached) so a single signal to
// `-pid` reaps the whole tree — notably `go run`'s compiled grandchild, and
// pnpm's Vite child. Their stdin is /dev/null ('ignore'): a PIPE on stdin is how
// the Go server detects the Tauri sidecar (ephemeral port + handshake), so the
// dev server must never be handed one, or it would pick a random port the Vite
// proxy can't reach.

import { spawn } from "node:child_process";
import { paths, repoRoot, withGoEnv } from "./lib.mjs";

const PB_PORT = 8090;

/** @type {{ name: string, child: import("node:child_process").ChildProcess }[]} */
const procs = [];
let shuttingDown = false;

function killTree(child) {
  if (
    child.exitCode !== null ||
    child.signalCode !== null ||
    child.pid == null
  ) {
    return;
  }
  try {
    // Negative pid → signal the whole process group (detached leader).
    process.kill(-child.pid, "SIGTERM");
  } catch {
    // Already gone, or group vanished — nothing to reap.
  }
}

function shutdown(reason, code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`\n[dev] ${reason} — stopping both processes…`);
  for (const { child } of procs) killTree(child);
  // Give the groups a moment to exit on SIGTERM, then leave.
  setTimeout(() => process.exit(code), 500).unref();
}

function start(name, cmd, args, opts = {}) {
  console.log(`[dev] starting ${name}:  ${cmd} ${args.join(" ")}`);
  const child = spawn(cmd, args, {
    detached: true,
    stdio: ["ignore", "inherit", "inherit"],
    ...opts,
  });
  procs.push({ name, child });

  child.on("exit", (code, signal) => {
    if (shuttingDown) return;
    shutdown(
      `${name} exited (code=${code ?? "null"} signal=${signal ?? "null"})`,
      code ?? 1,
    );
  });
  child.on("error", (err) => {
    if (shuttingDown) return;
    console.error(`[dev] ${name} failed to start: ${err.message}`);
    shutdown(`${name} error`, 1);
  });
  return child;
}

// PocketBase on the fixed dev port. cwd = apps/server so pb_data/ (gitignored)
// lands beside main.go; withGoEnv keeps the go caches writable on CI/sandboxes.
start("server", "go", ["run", ".", "serve", `--http=127.0.0.1:${PB_PORT}`], {
  cwd: paths.serverDir,
  env: withGoEnv(),
});

// Vite HMR dev server for the SPA (proxies the API to PocketBase).
start("app", "pnpm", ["--filter", "app", "dev"], { cwd: repoRoot });

for (const sig of ["SIGINT", "SIGTERM"]) {
  process.on(sig, () => shutdown(`received ${sig}`));
}
