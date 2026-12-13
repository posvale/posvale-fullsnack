// The starter auth layer (#9) — USER-OWNED (not generated): a fresh scaffold is
// expected to edit this. It wraps the shared PocketBase client (lib/pb.ts) in a
// small reactive `useAuth` composable that the app shell, the router guard, and
// the generated views all share.
//
// Scope (#9): email + password only, against the `users` auth collection. No
// signup / reset / profile edit — those rules are locked on the backend. The
// session is a localStorage Bearer token (the SDK default store); boot
// rehydrates it and revalidates with authRefresh().
import { computed, ref } from "vue";
import type { AuthRecord } from "pocketbase";
import { pb } from "./pb";

/** The demo user shape we read off the `users` auth record. */
export interface DemoUser {
  id: string;
  email: string;
  role: "admin" | "member";
  name: string;
  verified: boolean;
}

function toDemoUser(record: AuthRecord): DemoUser | null {
  if (!record) return null;
  return {
    id: record.id,
    email: record.email ?? "",
    role: record.role === "admin" ? "admin" : "member",
    name: typeof record.name === "string" ? record.name : "",
    verified: record.verified === true,
  };
}

// Module-level singletons: one shared reactive user across every useAuth() call.
// pb.authStore.onChange fires on login, logout, and token refresh, keeping this
// in sync with the source of truth (the localStorage-backed store).
const user = ref<DemoUser | null>(toDemoUser(pb.authStore.record));
pb.authStore.onChange(() => {
  user.value = toDemoUser(pb.authStore.record);
});

const isAuthed = computed(() => user.value !== null);

/**
 * Resolve the persisted session before the app mounts (#9): if a token is
 * present, revalidate it against the server; a stale/invalid token is cleared
 * so boot lands on a clean signed-out state rather than a broken session.
 */
export async function bootAuth(): Promise<void> {
  if (!pb.authStore.isValid) {
    pb.authStore.clear();
    return;
  }
  try {
    await pb.collection("users").authRefresh();
  } catch {
    pb.authStore.clear();
  }
}

async function login(email: string, password: string): Promise<void> {
  await pb.collection("users").authWithPassword(email, password);
}

function logout(): void {
  pb.authStore.clear();
}

/**
 * A COSMETIC UI mirror of the backend's authoritative access rules (#9): the
 * server enforces `contacts.delete` as admin-only regardless of this. Used to
 * hide/disable controls the current user could not action anyway.
 */
function can(action: string, resource: string): boolean {
  const current = user.value;
  if (!current) return false;
  if (resource === "contacts" && action === "delete") {
    return current.role === "admin";
  }
  // Any authenticated user may read/create/update contacts (mirror of the
  // `@request.auth.id != ""` rules).
  return true;
}

export function useAuth() {
  return { user, isAuthed, login, logout, can };
}
