// The Tarifas screen's ViewModel (MVVM) — ticket 08's bespoke feature (HioPOS
// lesson #3, "price by tariff"). A master/detail editor: a list of named tariffs
// on the left, and for the selected one a per-product price matrix on the right
// where each row shows the product's base PVP and an editable override. It can't
// reuse the generic CRUD kit's `children` because that has no product-`ref` field
// support without touching CrudScreen (owned by ticket 09) — so it's a small
// bespoke screen instead, reading products through the SAME `productRepository`
// the product sheet writes (di/container) so the matrix never drifts.
//   view  ->  this view-model  ->  generated composables (tariffs/prices) + repo
// Tariffs + their override rows are flat data via the generated-shape composables
// (mockClient); products are read through the domain repository.
import { computed, ref } from "vue";
import { productRepository } from "../../../../di/container";
import { useTariffs } from "../../../../generated/tariffs/useTariffs";
import { useTariffPrices } from "../../../../generated/tariffs/useTariffPrices";
import type { Tariff } from "../../../../generated/tariffs/types";
import type { Product } from "../../../products/domain/model/product";
import { applyPriceChange, type PriceChange } from "../../domain/price-change";

/** One product row in the selected tariff's price matrix. */
export interface PriceRow {
  product: Product;
  /** The product's base PVP (cents) — what applies with no override. */
  baseCents: number;
  /** The tariff's override for this product (cents), or null = uses base. */
  overrideCents: number | null;
}

/** Which rows the matrix shows — all, only re-priced, or only at base. */
export type MatrixFilter = "all" | "overridden" | "base";

export function useTariffEditor() {
  const tariffsRepo = useTariffs();
  const pricesRepo = useTariffPrices();

  const products = ref<Product[]>([]);
  const selectedId = ref<string | null>(null);
  const query = ref("");
  const filter = ref<MatrixFilter>("all");
  // Product ids ticked in the matrix, for the bulk price-change action. Cleared
  // when the tariff changes (a selection only makes sense within one tariff).
  const checkedIds = ref<Set<string>>(new Set());
  const loading = ref(true);
  const error = ref<string | null>(null);
  const saveError = ref<string | null>(null);

  const tariffs = computed(() => tariffsRepo.items.value);
  const selected = computed<Tariff | null>(
    () => tariffs.value.find((t) => t.id === selectedId.value) ?? null,
  );

  /** The price matrix for the selected tariff — every visible product with its
   *  base PVP and this tariff's override (null when it keeps the base), after the
   *  search text and the all/overridden/base filter. */
  const rows = computed<PriceRow[]>(() => {
    const tid = selectedId.value;
    if (!tid) return [];
    const q = query.value.trim().toLocaleLowerCase("es");
    const f = filter.value;
    return products.value
      .filter((p) => !q || p.name.toLocaleLowerCase("es").includes(q))
      .map((product) => {
        const hit = pricesRepo.items.value.find(
          (r) => r.tariff_id === tid && r.product_id === product.id,
        );
        return {
          product,
          baseCents: product.price_cents,
          overrideCents: hit ? hit.price_cents : null,
        };
      })
      .filter((row) => {
        if (f === "overridden") return row.overrideCents !== null;
        if (f === "base") return row.overrideCents === null;
        return true;
      });
  });

  // ---- row selection + bulk price change --------------------------------------

  /** The visible rows that are ticked (selection is scoped to what's on screen). */
  const checkedRows = computed<PriceRow[]>(() =>
    rows.value.filter((r) => checkedIds.value.has(r.product.id)),
  );
  const checkedCount = computed(() => checkedRows.value.length);
  const allVisibleChecked = computed(
    () => rows.value.length > 0 && rows.value.every((r) => checkedIds.value.has(r.product.id)),
  );

  function isChecked(productId: string): boolean {
    return checkedIds.value.has(productId);
  }
  function toggleChecked(productId: string): void {
    const next = new Set(checkedIds.value);
    if (next.has(productId)) next.delete(productId);
    else next.add(productId);
    checkedIds.value = next;
  }
  /** Tick/untick every currently-visible row (respects search + filter). */
  function toggleAllVisible(): void {
    if (allVisibleChecked.value) {
      checkedIds.value = new Set();
    } else {
      checkedIds.value = new Set(rows.value.map((r) => r.product.id));
    }
  }
  function clearChecked(): void {
    checkedIds.value = new Set();
  }

  /** The starting price a change applies from, per its basis. */
  function startCentsFor(row: PriceRow, basis: PriceChange["basis"]): number {
    if (basis === "current") return row.overrideCents ?? row.baseCents;
    return row.baseCents;
  }

  /** The resulting price for one row under a spec — for the modal's live preview
   *  (does not write anything). */
  function preview(row: PriceRow, spec: PriceChange): number {
    return applyPriceChange(startCentsFor(row, spec.basis), spec);
  }

  /** Apply a price-change spec to every checked product, writing each result as
   *  an override (setOverride clears it when the result equals the base). */
  async function applyChange(spec: PriceChange): Promise<void> {
    const targets = [...checkedRows.value];
    for (const row of targets) {
      const cents = applyPriceChange(startCentsFor(row, spec.basis), spec);
      await setOverride(row.product.id, cents);
    }
  }

  /** Clear the override on every checked product (back to base PVP). */
  async function resetCheckedToBase(): Promise<void> {
    const targets = [...checkedRows.value];
    for (const row of targets) await setOverride(row.product.id, null);
  }

  /** How many products this tariff re-prices — the list subtitle / badge. */
  function overrideCount(tariffId: string): number {
    return pricesRepo.items.value.filter((r) => r.tariff_id === tariffId).length;
  }

  async function load(): Promise<void> {
    loading.value = true;
    error.value = null;
    const productsResult = await productRepository.getAll();
    productsResult.match(
      (list) => {
        products.value = [...list].sort((a, b) => a.name.localeCompare(b.name, "es"));
      },
      (e) => {
        error.value = e.message;
      },
    );
    await Promise.all([tariffsRepo.list(), pricesRepo.list()]);
    if (!selectedId.value) selectedId.value = tariffs.value[0]?.id ?? null;
    loading.value = false;
  }

  function select(id: string): void {
    selectedId.value = id;
    saveError.value = null;
    checkedIds.value = new Set();
  }

  /** Create a fresh tariff and select it (the manager renames it in place). */
  async function createTariff(): Promise<void> {
    saveError.value = null;
    const result = await tariffsRepo.create({ name: "Nueva tarifa", note: null });
    await result.match(
      async (created) => {
        await tariffsRepo.list();
        selectedId.value = created.id;
      },
      (e) => {
        saveError.value = e.message;
      },
    );
  }

  /** Persist a name/note edit on the selected tariff. */
  async function updateSelected(patch: { name?: string; note?: string | null }): Promise<void> {
    const t = selected.value;
    if (!t) return;
    saveError.value = null;
    const result = await tariffsRepo.update(t.id, patch);
    await result.match(
      async () => {
        await tariffsRepo.list();
      },
      (e) => {
        saveError.value = e.message;
      },
    );
  }

  /** Delete the selected tariff and every override row it owns. */
  async function removeSelected(): Promise<void> {
    const t = selected.value;
    if (!t) return;
    if (!window.confirm(`¿Eliminar la tarifa «${t.name}»? Se borrarán sus precios.`)) return;
    saveError.value = null;
    const owned = pricesRepo.items.value.filter((r) => r.tariff_id === t.id);
    for (const row of owned) await pricesRepo.remove(row.id);
    const result = await tariffsRepo.remove(t.id);
    await result.match(
      async () => {
        await Promise.all([tariffsRepo.list(), pricesRepo.list()]);
        selectedId.value = tariffs.value[0]?.id ?? null;
      },
      (e) => {
        saveError.value = e.message;
      },
    );
  }

  /**
   * Set (or clear) a product's override for the selected tariff. An empty/base
   * value removes the row so the product falls back to its base PVP; otherwise it
   * upserts. `cents` null → clear.
   */
  async function setOverride(productId: string, cents: number | null): Promise<void> {
    const tid = selectedId.value;
    if (!tid) return;
    saveError.value = null;
    const existing = pricesRepo.items.value.find(
      (r) => r.tariff_id === tid && r.product_id === productId,
    );
    const product = products.value.find((p) => p.id === productId);
    // Treat "same as base" as no override — keeps a tariff to only what it changes.
    const clear = cents == null || (product != null && cents === product.price_cents);

    let result;
    if (clear) {
      if (!existing) return;
      result = await pricesRepo.remove(existing.id);
    } else if (existing) {
      result = await pricesRepo.update(existing.id, { price_cents: cents });
    } else {
      result = await pricesRepo.create({ tariff_id: tid, product_id: productId, price_cents: cents });
    }
    await result.match(
      async () => {
        await pricesRepo.list();
      },
      (e: { message: string }) => {
        saveError.value = e.message;
      },
    );
  }

  return {
    tariffs,
    selected,
    selectedId,
    rows,
    query,
    filter,
    loading,
    error,
    saveError,
    overrideCount,
    // selection + bulk change
    checkedRows,
    checkedCount,
    allVisibleChecked,
    isChecked,
    toggleChecked,
    toggleAllVisible,
    clearChecked,
    preview,
    applyChange,
    resetCheckedToBase,
    // lifecycle / single edits
    load,
    select,
    createTariff,
    updateSelected,
    removeSelected,
    setOverride,
  };
}
