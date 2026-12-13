// Cross-compile the Go server into Tauri sidecar binaries (wayfinder #6, step 3).
//
// Tauri's `bundle.externalBin: ["binaries/server"]` resolves to
// `binaries/server-<rustc target triple>[.exe]`, so each desktop target needs a
// server binary cross-compiled for it and named by triple. CGO is off — the SPA
// is synced in and PocketBase uses pure-Go SQLite — so cross-compilation is just
// GOOS/GOARCH, with no C toolchain and no emulation (the ZenNotes recipe).
//
// Usage:
//   node build-sidecar.mjs                       # host triple only (local `tauri build`)
//   node build-sidecar.mjs aarch64-apple-darwin  # one explicit triple
//   node build-sidecar.mjs a b c                  # a release matrix
//   POSVALE_TARGETS="a,b" node build-sidecar.mjs   # matrix via env (for CI)

import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { syncWebDist } from "./sync-web-dist.mjs";
import {
  paths,
  goBuild,
  hostTriple,
  parseTargets,
  goPairFor,
  sidecarName,
  TRIPLE_TO_GO,
} from "./lib.mjs";

// Explicit targets from args/env, else the host triple (local `tauri build`).
const explicit = parseTargets(process.argv.slice(2), process.env);
const targets = explicit.length ? explicit : [hostTriple()];

// Fail fast on an unknown triple rather than emitting a mis-mapped binary.
const unknown = targets.filter((t) => !TRIPLE_TO_GO[t]);
if (unknown.length) {
  console.error(
    `unknown target triple(s): ${unknown.join(", ")}\n` +
      `supported: ${Object.keys(TRIPLE_TO_GO).join(", ")}`,
  );
  process.exit(1);
}

await syncWebDist();
await mkdir(paths.sidecarBinaries, { recursive: true });

for (const triple of targets) {
  const { GOOS, GOARCH } = goPairFor(triple);
  const name = sidecarName(triple);
  const out = resolve(paths.sidecarBinaries, name);

  console.log(`\ncross-compiling  ${triple}  (GOOS=${GOOS} GOARCH=${GOARCH})`);
  goBuild(out, { GOOS, GOARCH });
  console.log(`  -> src-tauri/binaries/${name}`);
}

console.log(
  `\nbuilt ${targets.length} sidecar binar${targets.length === 1 ? "y" : "ies"}.`,
);
