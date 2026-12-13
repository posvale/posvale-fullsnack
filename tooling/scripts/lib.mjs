// Shared helpers for the build pipeline (wayfinder #6).
//
// The pipeline turns one source tree into three deployables:
//   1. web / self-host  — the Go+PocketBase binary that embeds the SPA
//   2. desktop installers — Tauri bundling the SAME binary, cross-compiled per
//      target triple, as a sidecar
//   3. docs / marketing — VitePress (built independently, not via these scripts)
//
// Both (1) and (2) embed the SPA, so the load-bearing invariant is: the SPA is
// synced into the Go embed dir (apps/server/web/dist) BEFORE any `go build`.

import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { existsSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";

// tooling/scripts/lib.mjs  ->  repo root is two dirs up.
export const repoRoot = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
);

export const paths = {
  appDist: resolve(repoRoot, "apps/app/dist"),
  serverDir: resolve(repoRoot, "apps/server"),
  serverEmbed: resolve(repoRoot, "apps/server/web/dist"),
  serverBin: resolve(repoRoot, "apps/server/bin"),
  sidecarBinaries: resolve(repoRoot, "apps/desktop/src-tauri/binaries"),
};

/** Run a command, streaming its output; throw on a non-zero exit. */
export function run(cmd, args, { cwd = repoRoot, env } = {}) {
  const shown = [cmd, ...args].join(" ");
  console.log(
    `\x1b[2m$ ${shown}\x1b[0m${cwd !== repoRoot ? `  (in ${cwd})` : ""}`,
  );
  const res = spawnSync(cmd, args, {
    cwd,
    stdio: "inherit",
    env: env ?? process.env,
  });
  if (res.error) throw res.error;
  if (res.status !== 0) {
    throw new Error(`command failed (exit ${res.status}): ${shown}`);
  }
}

/**
 * Tauri's `externalBin` resolves `binaries/server` to `binaries/server-<rustc
 * target triple>[.exe]`. Go cross-compiles by GOOS/GOARCH, so we map each triple
 * we support to its Go pair. CGO is off (PocketBase uses the pure-Go
 * modernc.org/sqlite driver), so cross-compilation is just these two env vars —
 * no C toolchain, no emulation.
 */
export const TRIPLE_TO_GO = {
  "x86_64-unknown-linux-gnu": { GOOS: "linux", GOARCH: "amd64" },
  "aarch64-unknown-linux-gnu": { GOOS: "linux", GOARCH: "arm64" },
  "x86_64-apple-darwin": { GOOS: "darwin", GOARCH: "amd64" },
  "aarch64-apple-darwin": { GOOS: "darwin", GOARCH: "arm64" },
  "x86_64-pc-windows-msvc": { GOOS: "windows", GOARCH: "amd64" },
  "aarch64-pc-windows-msvc": { GOOS: "windows", GOARCH: "arm64" },
};

/**
 * Parse the explicit sidecar targets from CLI args and the POSVALE_TARGETS env
 * var (comma-separated), trimmed and de-duplicated in first-seen order. Returns
 * an empty array when neither is set — the caller then falls back to the host
 * triple, so this stays a pure function (no rustc spawn) and is unit-testable.
 */
export function parseTargets(argv = [], env = {}) {
  const fromEnv = (env.POSVALE_TARGETS ?? "").split(",");
  const all = [...argv, ...fromEnv].map((s) => s.trim()).filter(Boolean);
  return [...new Set(all)];
}

/** The GOOS/GOARCH pair for a triple; throws (listing the supported set) on an unknown one. */
export function goPairFor(triple) {
  const pair = TRIPLE_TO_GO[triple];
  if (!pair) {
    throw new Error(
      `unknown target triple: ${triple}\nsupported: ${Object.keys(TRIPLE_TO_GO).join(", ")}`,
    );
  }
  return pair;
}

/**
 * The Tauri sidecar filename for a triple: `server-<triple>` plus `.exe` on
 * Windows targets. Must match `externalBin: ["binaries/server"]`, which Tauri
 * resolves to `binaries/server-<triple>[.exe]`.
 */
export function sidecarName(triple) {
  const { GOOS } = goPairFor(triple);
  return `server-${triple}${GOOS === "windows" ? ".exe" : ""}`;
}

/** The rustc host target triple — the default (and only local) build target. */
export function hostTriple() {
  let res = spawnSync("rustc", ["--print", "host-tuple"], { encoding: "utf8" });
  let out = (res.stdout || "").trim();
  if (!out) {
    res = spawnSync("rustc", ["-vV"], { encoding: "utf8" });
    const m = (res.stdout || "").match(/^host:\s*(\S+)/m);
    out = m ? m[1] : "";
  }
  if (!out) {
    throw new Error(
      "could not determine the rustc host triple — is Rust installed? (needed to name the sidecar binary)",
    );
  }
  return out;
}

/**
 * Go's build/module cache defaults under $HOME; CI and sandboxed builders often
 * lack a writable HOME, which fails `go build` for a non-obvious reason. Point
 * the caches at a temp dir when HOME looks unwritable, mirroring the ZenNotes
 * "go-env" lesson from the reference study.
 */
export function withGoEnv(extra = {}) {
  const env = { ...process.env, ...extra };
  const home = env.HOME || env.USERPROFILE;
  if (!home || !existsSync(home)) {
    const cache = resolve(tmpdir(), "posvale-go-cache");
    mkdirSync(cache, { recursive: true });
    env.GOCACHE ??= resolve(cache, "build");
    env.GOMODCACHE ??= resolve(cache, "mod");
  }
  return env;
}

/**
 * The one canonical server build: a static (`CGO_ENABLED=0`, so pure-Go SQLite,
 * no C toolchain) `go build` of apps/server into `outPath`. `extraEnv` adds
 * GOOS/GOARCH for cross-compiles. Both the self-host and sidecar scripts go
 * through here, so the build flags live in exactly one place.
 */
export function goBuild(outPath, extraEnv = {}) {
  run("go", ["build", "-trimpath", "-ldflags=-s -w", "-o", outPath, "."], {
    cwd: paths.serverDir,
    env: withGoEnv({ CGO_ENABLED: "0", ...extraEnv }),
  });
}
