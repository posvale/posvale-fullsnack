import { computed } from "vue";
import { useQuery, useQueryClient, type QueryClient } from "@tanstack/vue-query";
import type { ResultAsync } from "neverthrow";
import { productRepository } from "../../../di/container";
import type { RepoError } from "../../../shared/errors";
import type { Product, ProductCreate, ProductUpdate } from "../domain/model/product";

/**
 * The single cache key the products list renders from. EVERY write path —
 * human (this composable) or agent (the copilot driver, ticket 04) — re-renders
 * the grid by invalidating this key, never by mutating a local snapshot. That
 * shared seam is the whole point of the ticket 04 prefactor: "the agent did it"
 * and "the user did it" both become "invalidate ['products']".
 */
export const PRODUCTS_QUERY_KEY = ["products"] as const;

/**
 * The ONE re-render seam: mark the products list stale so it refetches. Every
 * write path — this composable, the product sheet, and the copilot driver — calls
 * this, so "invalidate the catalog" has a single definition to change.
 */
export function invalidateProducts(queryClient: QueryClient): Promise<void> {
  return queryClient.invalidateQueries({ queryKey: PRODUCTS_QUERY_KEY });
}

/**
 * Reactive access to products, now backed by TanStack Vue Query (ticket 04 §7):
 * `items` is the cache-backed list, `list()` refetches, and the write ops
 * invalidate PRODUCTS_QUERY_KEY on success so the grid re-renders from cache.
 * The codegen-shape surface (`items`, `loading`, `error`, `list/get/create/
 * update/remove`) is preserved so callers move by feel, not by rewrite.
 */
export function useProducts() {
  const queryClient = useQueryClient();

  // `useQuery` fetches on mount and on invalidation. The queryFn MUST UNWRAP the
  // neverthrow Result: getAll() resolves to Result<Product[], RepoError> and never
  // rejects, so a bare `return getAll()` would make `data` a Result wrapper and
  // hide an Err as success. We throw the RepoError instead — `data` stays
  // Product[] and a domain error surfaces as the query's `error`.
  const query = useQuery<Product[], RepoError>({
    queryKey: PRODUCTS_QUERY_KEY,
    queryFn: async (): Promise<Product[]> => {
      const r = await productRepository.getAll();
      return r.match<Product[]>(
        (list) => [...list].sort((a, b) => a.name.localeCompare(b.name, "es")),
        (e) => {
          throw e;
        },
      );
    },
  });

  // Cache-backed, read-only. `data` is `Product[] | undefined` until the first
  // fetch resolves, so callers see `[]` while loading — never a torn snapshot.
  const items = computed<Product[]>(() => query.data.value ?? []);
  const loading = query.isLoading;
  const error = computed<string | null>(
    () => (query.error.value as RepoError | null)?.message ?? null,
  );

  /** Invalidate the products cache — the one re-render seam every write goes
   *  through. Exposed so a caller can force the reflect explicitly if needed. */
  function invalidate(): Promise<void> {
    return invalidateProducts(queryClient);
  }

  /** Refetch the list. Kept for the onMounted call-site shape; the query already
   *  fetches on mount, so this just forces a refresh. */
  async function list(): Promise<void> {
    await query.refetch();
  }

  function get(id: string): ResultAsync<Product, RepoError> {
    return productRepository.getById(id);
  }

  // The write ops still return the ResultAsync for the caller to `.match` on (so
  // errors surface where they always did), and invalidate the list on success via
  // `.map` (runs on the Ok path only) so the grid re-renders from cache — no
  // in-place `items` mutation anywhere.
  function create(data: ProductCreate): ResultAsync<Product, RepoError> {
    return productRepository.create(data).map((p) => {
      void invalidate();
      return p;
    });
  }

  function update(id: string, data: ProductUpdate): ResultAsync<Product, RepoError> {
    return productRepository.update(id, data).map((p) => {
      void invalidate();
      return p;
    });
  }

  function remove(id: string): ResultAsync<boolean, RepoError> {
    return productRepository.remove(id).map((ok) => {
      void invalidate();
      return ok;
    });
  }

  return { items, loading, error, list, get, create, update, remove, invalidate };
}
