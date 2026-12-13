// The Node/Vite adapter for the dev-local key-wall relay (ticket 02 §1, Phase 1).
// A thin shell around the pure `relayAnthropic` core: it holds ANTHROPIC_API_KEY
// server-side, buffers the (small) request, calls the core, then pipes the
// upstream SSE stream to the Node response UNBUFFERED. This file is imported only
// by vite.config.ts (Node) — NEVER by any src/ module — so the real key can never
// enter the client bundle. Dev-only; Phase 2 swaps this for a standalone edge
// proxy behind the identical /v1/messages contract.
import type { Plugin } from "vite";
import { Readable } from "node:stream";
import type { IncomingMessage, ServerResponse } from "node:http";
import {
  relayAnthropic,
  RELAY_MOUNT,
  DEFAULT_UPSTREAM,
} from "./src/modules/copilot/driver/anthropic-relay-core";

/** Buffer the (small) request body — only the RESPONSE must stream. */
function readBody(req: IncomingMessage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => chunks.push(c));
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

/** The headers the relay forwards, as a plain lowercase-keyed record. */
function pickHeaders(
  raw: IncomingMessage["headers"],
): Record<string, string | undefined> {
  const one = (v: string | string[] | undefined): string | undefined =>
    Array.isArray(v) ? v[0] : v;
  return {
    "content-type": one(raw["content-type"]),
    "anthropic-version": one(raw["anthropic-version"]),
    "anthropic-beta": one(raw["anthropic-beta"]),
  };
}

async function handle(
  req: IncomingMessage,
  res: ServerResponse,
  next: (err?: unknown) => void,
): Promise<void> {
  if (!req.url || req.method !== "POST" || !req.url.startsWith(RELAY_MOUNT)) {
    return next();
  }
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    res.statusCode = 500;
    res.end(
      "ANTHROPIC_API_KEY is not set on the dev server — start it with the key in the environment.",
    );
    return;
  }
  const baseUrl = process.env.ANTHROPIC_BASE_URL ?? DEFAULT_UPSTREAM;
  const path = req.url.slice(RELAY_MOUNT.length) || "/v1/messages";

  try {
    const body = await readBody(req);
    const relayed = await relayAnthropic({
      apiKey,
      baseUrl,
      path,
      body,
      headers: pickHeaders(req.headers),
    });
    res.statusCode = relayed.status;
    for (const [key, value] of Object.entries(relayed.headers)) {
      res.setHeader(key, value);
    }
    res.flushHeaders?.();
    if (relayed.body) {
      // Pipe the upstream stream straight through — no full-body buffering.
      Readable.fromWeb(relayed.body).pipe(res);
    } else {
      res.end();
    }
  } catch (error) {
    res.statusCode = 502;
    res.end(`Relay error: ${String(error)}`);
  }
}

/**
 * The Vite dev-server plugin. Dev-only (`apply:'serve'`). Vite dev does not add
 * compression, and the core's no-transform / x-accel-buffering headers guard
 * against any intermediary buffering the SSE stream.
 */
export function anthropicRelayPlugin(): Plugin {
  return {
    name: "posvale-anthropic-relay",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        void handle(req, res, next);
      });
    },
  };
}
