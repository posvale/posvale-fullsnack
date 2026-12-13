// The shared PocketBase client singleton (#7). Every module's data composable
// and the auth layer (#9) talk to the backend through this one instance, so
// there is a single auth store and a single base URL for the whole SPA.
//
// Base URL = the served origin. In production the Go/PocketBase binary serves
// this SPA and its `/api` at the same origin; in dev Vite serves the SPA and
// proxies `/api` (+ SSE, + `/_/`) to PocketBase; under Tauri the webview loads
// the served 127.0.0.1 origin. In all three, `window.location.origin` is the
// correct base (#7).
//
// The SDK's default browser auth store is a localStorage-backed store, so the
// session persists as a Bearer token keyed to that origin (#9) — no cookie.
// Boot rehydrates it and validates via authRefresh() (see lib/auth.ts).
import PocketBase from "pocketbase";

export const pb = new PocketBase(window.location.origin);
