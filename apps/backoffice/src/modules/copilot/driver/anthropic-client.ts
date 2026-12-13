// The browser-side Anthropic client, pointed at the dev-local relay (ticket 02).
// The SDK appends `/v1/messages` to `baseURL`, so it reaches the relay mount; the
// relay injects the REAL key server-side. `dangerouslyAllowBrowser` is benign
// here — only a PLACEHOLDER key sits in the client, so nothing extractable ships
// (ticket 02 §1). The ClaudeDriver (ticket 04) builds its Tool Runner on this.
import Anthropic from "@anthropic-ai/sdk";
import { RELAY_MOUNT } from "./anthropic-relay-core";

/**
 * A benign placeholder — the ONLY key value that ships in the browser bundle. The
 * relay replaces it with the real `ANTHROPIC_API_KEY` server-side, so the real
 * key is never importable or extractable from client code.
 */
export const PLACEHOLDER_KEY = "posvale-relay-placeholder";

/**
 * The interactive default (ticket 02 §4): near-Opus tool-use quality at lower
 * latency for a live-typing copilot. Escalating to `claude-opus-5` is a one-line
 * swap here — the driver is model-agnostic.
 */
export const COPILOT_MODEL = "claude-sonnet-5";

/**
 * Build the relay-pointed Anthropic client. `baseURL` is the current origin +
 * the relay mount, so it works under whatever host/port the dev server runs on.
 */
export function createAnthropicClient(): Anthropic {
  return new Anthropic({
    apiKey: PLACEHOLDER_KEY,
    baseURL: `${window.location.origin}${RELAY_MOUNT}`,
    dangerouslyAllowBrowser: true,
  });
}
