// Sync the built SPA into the Go embed dir (wayfinder #6, step 1).
//
// `//go:embed all:dist` can only reference files INSIDE apps/server/web, so the
// Vite output at apps/app/dist must be COPIED in before `go build` — a sibling
// app's dist is unreachable by the embed directive. This is the first step of
// every server build (self-host binary AND desktop sidecar), so both build
// scripts call syncWebDist() to stay self-sufficient when run standalone.

import { cp, mkdir, rm, writeFile, access } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { paths } from "./lib.mjs";

/** Clear apps/server/web/dist and copy the freshly built apps/app/dist into it. */
export async function syncWebDist() {
  try {
    await access(resolve(paths.appDist, "index.html"));
  } catch {
    throw new Error(
      `apps/app/dist/index.html not found — build the SPA first ` +
        `(\`pnpm --filter app build\`). The embed dir can only be filled from a built SPA.`,
    );
  }

  // Replace the whole dir so a file removed from the SPA never lingers embedded.
  await rm(paths.serverEmbed, { recursive: true, force: true });
  await mkdir(paths.serverEmbed, { recursive: true });
  await cp(paths.appDist, paths.serverEmbed, { recursive: true });

  // Keep the committed placeholder so a later `git status` / clean checkout
  // still has the file the embed dir needs to compile with no bundle present.
  await writeFile(resolve(paths.serverEmbed, ".gitkeep"), "");

  console.log(`synced SPA  apps/app/dist -> apps/server/web/dist`);
}

// Direct invocation: `node tooling/scripts/sync-web-dist.mjs`
if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  syncWebDist().catch((err) => {
    console.error(err.message ?? err);
    process.exit(1);
  });
}
