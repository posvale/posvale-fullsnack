// Build the self-host / web deployable (wayfinder #6, step 2).
//
// Sync the SPA into the embed dir, then `go build` the PocketBase server for the
// HOST platform into apps/server/bin/. This is the standalone binary you deploy
// on a server or run locally: it embeds the SPA and serves it alongside the
// PocketBase API + admin UI. (The desktop sidecar is the SAME server, but
// cross-compiled per target triple — see build-sidecar.mjs.)

import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { syncWebDist } from "./sync-web-dist.mjs";
import { paths, goBuild } from "./lib.mjs";

const binName = process.platform === "win32" ? "server.exe" : "server";
const outPath = resolve(paths.serverBin, binName);

await syncWebDist();
await mkdir(paths.serverBin, { recursive: true });

// CGO off (goBuild's default) → a fully static binary (PocketBase uses pure-Go
// SQLite), so the self-host deployable drops onto any same-OS/arch host —
// including a scratch container — with no shared-library dependencies.
goBuild(outPath);

console.log(`built self-host server -> apps/server/bin/${binName}`);
