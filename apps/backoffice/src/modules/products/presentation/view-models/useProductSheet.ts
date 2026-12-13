// The product sheet's ViewModel (MVVM) — the composable that owns the editor's
// UI state and coordinates the domain, so the .vue view stays a thin binding.
// This is ticket 04's reference shape for every later bespoke feature:
//   view  ->  this view-model  ->  use-case (writes) / repository (reads)  ->  mock
// Writes go through the injected `SaveProduct` use-case (validation lives there);
// the single-record read goes straight to the repository (no rule to enforce).
// Reference data (categorías, estaciones, modificadores) comes from the generated
// composables, consumed here as infrastructure.
import { computed, reactive, ref } from "vue";
import { useQueryClient } from "@tanstack/vue-query";
import type { ResultAsync } from "neverthrow";
import { productRepository, saveProduct } from "../../../../di/container";
import type { RepoError } from "../../../../shared/errors";
import { invalidateProducts } from "../useProducts";
import {
  ALLERGENS,
  DEFAULT_HALF_PORTION_PCT,
  blankProductFields,
  eightySixUntil,
  productState,
  type Product,
  type ProductFields,
} from "../../domain/model/product";
import { courseLabel, euros, PRODUCT_COLORS } from "../labels";
import { parseEuros } from "../parse";
import { useCategories } from "../../../../generated/categories/useCategories";
import { useStations } from "../../../../generated/stations/useStations";
import { useModifierGroups } from "../../../../generated/modifiers/useModifierGroups";
import { useModifiers } from "../../../../generated/modifiers/useModifiers";
import { useProductModifierGroups } from "../../../../generated/modifiers/useProductModifierGroups";
import type {
  Modifier,
  ModifierGroup,
  ProductModifierGroup,
} from "../../../../generated/modifiers/types";

/** One attached modifier group with its options (options read-only in the sheet)
 *  plus the join row, so the sheet can detach/reorder it (ticket 07). */
export interface AttachedGroup {
  join: ProductModifierGroup;
  group: ModifierGroup;
  options: Modifier[];
}

/** One row of the right-column "Estado" panel. */
export interface StatusRow {
  label: string;
  value: string;
}

export function useProductSheet(productId: string | null) {
  const isNew = productId == null;

  // The sheet writes through SaveProduct directly (not useProducts), so it holds
  // its own handle to the query cache to re-render the list on a successful save —
  // the same ['products'] invalidation seam every other write path uses.
  const queryClient = useQueryClient();

  // The editable draft — a working copy the view binds to; nothing persists until
  // save(). Price is edited through a text buffer (`priceText`) so the field keeps
  // exactly what the user typed while `draft.price_cents` tracks the parsed value.
  const draft = reactive<ProductFields>(blankProductFields());
  const priceText = ref("");

  const loading = ref(true);
  const saving = ref(false);
  const notFound = ref(false);
  const error = ref<string | null>(null);
  const title = ref(isNew ? "Nuevo producto" : "Producto");

  const categories = useCategories();
  const stations = useStations();
  const groups = useModifierGroups();
  const modifiers = useModifiers();
  const attached = useProductModifierGroups();

  /** Copy persisted fields into the reactive draft and seed the price buffer. */
  function fillDraft(source: ProductFields): void {
    Object.assign(draft, blankProductFields(), {
      ...source,
      allergens: [...source.allergens],
    } satisfies ProductFields);
    priceText.value = euros(draft.price_cents);
  }

  async function load(): Promise<void> {
    loading.value = true;
    error.value = null;

    // Reference data first — the selects and modifier panel read from it, and a
    // new product defaults its category/station/colour to the first of each.
    await Promise.all([
      categories.list(),
      stations.list(),
      groups.list(),
      modifiers.list(),
    ]);

    if (isNew) {
      fillDraft(blankProductFields());
      draft.category_id = categories.items.value[0]?.id ?? "";
      draft.station_id = stations.items.value[0]?.id ?? null;
      draft.button_color = PRODUCT_COLORS[0];
    } else {
      const result = await productRepository.getById(productId);
      result.match(
        (p: Product) => {
          fillDraft(p);
          title.value = p.name;
        },
        () => {
          notFound.value = true;
        },
      );
      await attached.list(productId);
    }

    loading.value = false;
  }

  // ----- reference lookups -----
  const categoryOptions = computed(() => categories.items.value);
  const stationOptions = computed(() => stations.items.value);

  /** The product's attached modifier groups (ordered by the join's `sort`), each
   *  with its options and its join row so the sheet can detach/reorder. */
  const attachedGroups = computed<AttachedGroup[]>(() => {
    const groupById = new Map(groups.items.value.map((g) => [g.id, g]));
    return attached.items.value
      .map((join) => ({ join, group: groupById.get(join.group_id) }))
      .filter((x): x is { join: ProductModifierGroup; group: ModifierGroup } => x.group != null)
      .map(({ join, group }) => ({
        join,
        group,
        options: modifiers.items.value.filter((m) => m.group_id === group.id),
      }));
  });

  /** Groups not yet attached — the "+ Añadir" picker's choices. */
  const availableGroups = computed<ModifierGroup[]>(() => {
    const attachedIds = new Set(attached.items.value.map((j) => j.group_id));
    return groups.items.value.filter((g) => !attachedIds.has(g.id));
  });

  /** Attaching/reordering write the join collection directly (like the config
   *  screens) — they need the saved product's id, so they no-op on a new sheet
   *  until it is saved. Options themselves are edited on the Modificadores screen. */
  const canAttach = computed(() => productId != null);

  async function attachGroup(groupId: string): Promise<void> {
    if (productId == null || !groupId) return;
    const sort = attached.items.value.length;
    const result = await attached.create({ product_id: productId, group_id: groupId, sort });
    await result.match(
      () => attached.list(productId),
      (e) => {
        error.value = e.message;
      },
    );
  }

  async function detachGroup(joinId: string): Promise<void> {
    if (productId == null) return;
    const result = await attached.remove(joinId);
    await result.match(
      () => attached.list(productId),
      (e) => {
        error.value = e.message;
      },
    );
  }

  /** Swap a group's order with its neighbour by exchanging the two join `sort`s. */
  async function moveGroup(joinId: string, dir: -1 | 1): Promise<void> {
    if (productId == null) return;
    const ordered = attachedGroups.value.map((a) => a.join);
    const i = ordered.findIndex((j) => j.id === joinId);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= ordered.length) return;
    const a = ordered[i];
    const b = ordered[j];
    if (!a || !b) return;
    await attached.update(a.id, { sort: b.sort });
    await attached.update(b.id, { sort: a.sort });
    await attached.list(productId);
  }

  // ----- derived edit state -----
  const priceCents = computed(() => parseEuros(priceText.value));

  /** Fold the parsed price back into the draft (called on every price input). */
  function commitPrice(): void {
    draft.price_cents = priceCents.value;
  }

  const halfEnabled = computed(
    () => draft.half_portion_pct != null && draft.half_portion_pct > 0,
  );
  const halfHint = computed(() =>
    halfEnabled.value ? `${draft.half_portion_pct} % del PVP` : "desactivada",
  );
  function toggleHalf(on: boolean): void {
    draft.half_portion_pct = on
      ? (draft.half_portion_pct ?? DEFAULT_HALF_PORTION_PCT)
      : null;
  }

  const isSixed = computed(() => productState(asProduct()) === "eighty_sixed");
  function toggle86(on: boolean): void {
    draft.eighty_sixed_until = on ? eightySixUntil() : null;
  }

  function isAllergen(name: string): boolean {
    return draft.allergens.includes(name);
  }
  function toggleAllergen(name: string): void {
    const i = draft.allergens.indexOf(name);
    if (i >= 0) draft.allergens.splice(i, 1);
    else draft.allergens.push(name);
  }

  function setColor(color: string | null): void {
    draft.button_color = color;
  }

  // ----- live preview (right column) -----
  /** A throwaway Product view of the draft so domain rules (productState) apply. */
  function asProduct(): Product {
    return {
      ...(draft as ProductFields),
      id: "",
      created: "",
      updated: "",
      collectionId: "",
      collectionName: "products",
    };
  }

  const preview = computed(() => ({
    name: draft.name.trim() || "Producto sin nombre",
    priceLabel: `${euros(priceCents.value)} €`,
    taxLabel: `IVA ${draft.tax_rate}%`,
    color: draft.button_color,
    is86: isSixed.value,
    hidden: !draft.visible_in_pos && !isSixed.value,
  }));

  const status = computed<StatusRow[]>(() => {
    const stationName =
      stationOptions.value.find((s) => s.id === draft.station_id)?.name ?? "—";
    return [
      { label: "Visible en TPV", value: draft.visible_in_pos ? "Sí" : "No" },
      { label: "Disponibilidad", value: isSixed.value ? "86 · agotado" : "Disponible" },
      { label: "Estación", value: stationName },
      { label: "Pase", value: courseLabel(draft.course) },
      { label: "Alérgenos", value: draft.allergens.length ? String(draft.allergens.length) : "—" },
      { label: "Modificadores", value: attachedGroups.value.length ? String(attachedGroups.value.length) : "—" },
    ];
  });

  // ----- save -----
  function save(): ResultAsync<Product, RepoError> {
    saving.value = true;
    commitPrice();
    const fields: ProductFields = { ...draft, allergens: [...draft.allergens] };
    const result = saveProduct.execute(productId, fields);
    // Mirror the error as VM state; the view still gets the Result to branch on
    // (navigate back to the list on ok, keep the sheet open on err). On success,
    // invalidate ['products'] so the list reflects the create/edit on return.
    result.match(
      () => {
        void invalidateProducts(queryClient);
        saving.value = false;
      },
      (e) => {
        error.value = e.message;
        saving.value = false;
      },
    );
    return result;
  }

  return {
    isNew,
    title,
    loading,
    saving,
    notFound,
    error,
    draft,
    priceText,
    commitPrice,
    categoryOptions,
    stationOptions,
    attachedGroups,
    availableGroups,
    canAttach,
    attachGroup,
    detachGroup,
    moveGroup,
    allergens: ALLERGENS,
    isAllergen,
    toggleAllergen,
    colors: PRODUCT_COLORS,
    setColor,
    halfEnabled,
    halfHint,
    toggleHalf,
    isSixed,
    toggle86,
    preview,
    status,
    load,
    save,
  };
}
