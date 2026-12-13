import { shallowRef, type Ref } from "vue";
import { ResultAsync, okAsync, errAsync } from "neverthrow";
import { RepoError, NotFoundError } from "../../shared/errors";
import { generateId, now } from "./ids";

/**
 * The system fields every PocketBase record carries. Mock records include them
 * so the shape a screen reads is identical to what the real backend returns.
 */
export interface SystemFields {
  id: string;
  created: string;
  updated: string;
  collectionId: string;
  collectionName: string;
}

/**
 * A reactive in-memory collection — the storage primitive the mock layer is
 * built on. It is deliberately NOT a domain repository: the bespoke
 * `ProductRepository` / `FloorRepository` are their own hand-written contracts
 * and merely use a store underneath, while the flat generated-CRUD composables
 * read a store directly (mirroring how a generated composable is itself the
 * infra-provided repository). Rows live in a `shallowRef`, replaced wholesale on
 * every mutation, so any screen reading `items` re-renders when another screen
 * mutates the same collection within the session — this is what makes
 * edits/creates/deletes survive navigation with no backend. Every fallible op
 * returns `ResultAsync` (neverthrow); nothing throws.
 */
export class CollectionStore<T extends SystemFields> {
  /** The live rows. Read `.value` in composables; never mutate in place. */
  readonly items: Ref<T[]>;
  private readonly name: string;

  constructor(name: string, seed: T[]) {
    this.name = name;
    this.items = shallowRef<T[]>([...seed]);
  }

  /** Every row, in insertion order (callers sort as needed). */
  list(): ResultAsync<T[], RepoError> {
    return okAsync([...this.items.value]);
  }

  /** One row by id, or `NotFoundError`. */
  get(id: string): ResultAsync<T, RepoError> {
    const found = this.items.value.find((r) => r.id === id);
    return found ? okAsync(found) : errAsync(new NotFoundError(this.name, id));
  }

  /** Insert a row, stamping id + system fields the way PocketBase would. */
  create(fields: Omit<T, keyof SystemFields>): ResultAsync<T, RepoError> {
    const stamp = now();
    const record = {
      ...fields,
      id: generateId(),
      created: stamp,
      updated: stamp,
      collectionId: this.name,
      collectionName: this.name,
    } as unknown as T;
    this.items.value = [...this.items.value, record];
    return okAsync(record);
  }

  /** Patch a row's fields, bumping `updated`; `NotFoundError` if absent. */
  update(
    id: string,
    patch: Partial<Omit<T, keyof SystemFields>>,
  ): ResultAsync<T, RepoError> {
    const idx = this.items.value.findIndex((r) => r.id === id);
    if (idx < 0) return errAsync(new NotFoundError(this.name, id));
    const record = { ...this.items.value[idx], ...patch, updated: now() } as T;
    const next = [...this.items.value];
    next[idx] = record;
    this.items.value = next;
    return okAsync(record);
  }

  /** Remove a row; `NotFoundError` if it was not there. */
  remove(id: string): ResultAsync<boolean, RepoError> {
    if (!this.items.value.some((r) => r.id === id)) {
      return errAsync(new NotFoundError(this.name, id));
    }
    this.items.value = this.items.value.filter((r) => r.id !== id);
    return okAsync(true);
  }
}
