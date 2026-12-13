// The pure, web-only core of the dev-local key-wall relay (ticket 02). It knows
// nothing about Node or Vite — only `fetch` and web streams — so it is type-
// checked by the app build and unit-testable with a fake `fetchImpl` (no server,
// no key). The Node/Vite adapter (../../../../dev-relay.ts) is a thin shell around
// this: buffer the request → call `relayAnthropic` → pipe the returned stream out.
//
// The relay is DUMB by design: it holds the key and forwards /v1/messages, but it
// does NOT run the multi-turn loop (that lives in the SPA, with the mock tools) —
// and it MUST NOT buffer the response, so the client's stream:true loop receives
// token deltas incrementally (ticket 02 §5).

/** The mount the client SDK's `baseURL` points at; the SDK appends /v1/messages. */
export const RELAY_MOUNT = "/__anthropic";

/** Default upstream; overridable so a probe can point at a local fake. */
export const DEFAULT_UPSTREAM = "https://api.anthropic.com";

export interface RelayOptions {
  /** The REAL key, injected server-side — never the client's placeholder. */
  apiKey: string;
  /** Upstream origin, e.g. https://api.anthropic.com. */
  baseUrl: string;
  /** The subpath after the mount, e.g. /v1/messages. */
  path: string;
  /** The raw request body to forward. */
  body: Uint8Array | string;
  /** Incoming headers — we forward version/beta, and never the placeholder key. */
  headers: Record<string, string | undefined>;
  /** Injectable for tests; defaults to global fetch. */
  fetchImpl?: typeof fetch;
}

export interface RelayResponse {
  status: number;
  headers: Record<string, string>;
  /** The upstream body, UNCONSUMED — the caller streams it through unbuffered. */
  body: ReadableStream<Uint8Array> | null;
}

/**
 * Inject the real key, forward the Anthropic version/beta headers, POST upstream,
 * and hand back the upstream response with its body STILL A STREAM (never
 * `await response.text()`), so the caller can pipe it through as it arrives.
 */
export async function relayAnthropic(opts: RelayOptions): Promise<RelayResponse> {
  const doFetch = opts.fetchImpl ?? fetch;
  const upstreamHeaders: Record<string, string> = {
    "content-type": opts.headers["content-type"] ?? "application/json",
    // Inject the real key here — the client only ever holds a placeholder.
    "x-api-key": opts.apiKey,
    "anthropic-version": opts.headers["anthropic-version"] ?? "2023-06-01",
  };
  // Forward the beta opt-in header the Tool Runner sends (ticket 02 §5).
  if (opts.headers["anthropic-beta"]) {
    upstreamHeaders["anthropic-beta"] = opts.headers["anthropic-beta"];
  }

  const upstream = await doFetch(`${opts.baseUrl}${opts.path}`, {
    method: "POST",
    headers: upstreamHeaders,
    // `Uint8Array | string` is a valid fetch body; the cast only bridges the
    // TS 5.7 typed-array generic (`Uint8Array<ArrayBufferLike>`) vs BodyInit.
    body: opts.body as BodyInit,
  });

  const headers: Record<string, string> = {};
  const contentType = upstream.headers.get("content-type");
  if (contentType) headers["content-type"] = contentType;
  const requestId = upstream.headers.get("request-id");
  if (requestId) headers["request-id"] = requestId;
  // Discourage any intermediary from buffering the SSE stream.
  headers["cache-control"] = "no-cache, no-transform";
  headers["x-accel-buffering"] = "no";

  return { status: upstream.status, headers, body: upstream.body };
}
