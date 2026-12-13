<script setup lang="ts">
// The products list — the catalogue table that is the entry point to the product
// sheet (ticket 04): swatch + name,
// categoría, precio, IVA, estación, pase, estado; category filter pills + the
// shell's search; "+ Nuevo producto". Reads the mock layer through the codegen-
// shape composables (useProducts / useCategories / useStations) so the eventual
// real backend drops in behind the same surface — this screen also proves
// ticket 02's mock layer is wired end to end.
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import { useProducts } from "./useProducts";
import {
  TAX_RATES,
  productState,
  type Product,
  type ProductCourse,
  type ProductFields,
  type TaxRate,
} from "../domain/model/product";
import { COURSE_OPTIONS, courseLabel, euros, stateBadge } from "./labels";
import { parseEuros } from "./parse";
import { useCategories } from "../../../generated/categories/useCategories";
import { useStations } from "../../../generated/stations/useStations";
import ScreenPanel from "../../../shell/ScreenPanel.vue";

const router = useRouter();

const products = useProducts();
const categories = useCategories();
const stations = useStations();

// Load the three collections the row draws from. list() fills each composable's
// reactive `items`; the mock layer resolves synchronously, but awaiting keeps the
// shape identical for the real async backend later.
onMounted(async () => {
  await Promise.all([products.list(), categories.list(), stations.list()]);
});

// Keep the teleported combo dropdown pinned under its cell as the page moves,
// and dismiss the row menu on scroll/resize (its anchor would drift) or Escape.
function onViewportChange(): void {
  updateComboRect();
  if (menuFor.value) closeMenu();
}
function onGlobalKeydown(e: KeyboardEvent): void {
  if (menuFor.value && e.key === "Escape") closeMenu();
}
onMounted(() => {
  window.addEventListener("scroll", onViewportChange, true);
  window.addEventListener("resize", onViewportChange);
  window.addEventListener("keydown", onGlobalKeydown);
});
onBeforeUnmount(() => {
  window.removeEventListener("scroll", onViewportChange, true);
  window.removeEventListener("resize", onViewportChange);
  window.removeEventListener("keydown", onGlobalKeydown);
});

// id → record lookups so a product row can show category/station names (the
// domain stores ids; labels are a view concern).
const categoryById = computed(
  () => new Map(categories.items.value.map((c) => [c.id, c])),
);
const stationById = computed(
  () => new Map(stations.items.value.map((s) => [s.id, s.name])),
);

// null = "Todas". Pills follow the categories' touch-grid order (sorted by list()).
const selectedCat = ref<string | null>(null);

// The search box used to live in the shared shell topbar (lib/search.ts). The
// dashboard-vue shell has no such seam (#5), so the filter term is now local
// state on this screen: it lives in the navbar #actions box, and unmounting the
// screen resets it — no cross-screen leak.
const search = ref("");
const query = computed(() => search.value.trim().toLowerCase());

const filtered = computed(() =>
  products.items.value.filter(
    (p) =>
      (selectedCat.value === null || p.category_id === selectedCat.value) &&
      p.name.toLowerCase().includes(query.value),
  ),
);

const countText = computed(
  () =>
    `${filtered.value.length} de ${products.items.value.length} productos · registro propio de Posvale`,
);

// ---- row multi-selection ---------------------------------------------------
// A Set of selected product ids drives the bulk-action bar. The row checkbox is
// hidden until the row is hovered (see CSS) so the grid stays calm; a checked
// row keeps its box visible. Selection survives filtering — a hidden row can
// stay selected — but the header "select all" and the visible count only ever
// reason about the currently `filtered` rows.
const selected = ref<Set<string>>(new Set());

function isSelected(id: string): boolean {
  return selected.value.has(id);
}
function toggleRow(id: string, on: boolean): void {
  const next = new Set(selected.value);
  if (on) next.add(id);
  else next.delete(id);
  selected.value = next;
}

// Selected ids that are actually in view — the set the bulk bar acts on.
const selectedVisible = computed(() =>
  filtered.value.filter((p) => selected.value.has(p.id)),
);
const selectedCount = computed(() => selectedVisible.value.length);
const allSelected = computed(
  () => filtered.value.length > 0 && selectedCount.value === filtered.value.length,
);
const someSelected = computed(
  () => selectedCount.value > 0 && !allSelected.value,
);

/** Header checkbox: select or clear every currently filtered row. */
function toggleAll(on: boolean): void {
  const next = new Set(selected.value);
  for (const p of filtered.value) {
    if (on) next.add(p.id);
    else next.delete(p.id);
  }
  selected.value = next;
}
function clearSelection(): void {
  selected.value = new Set();
}

// ---- keyboard row cursor (desktop-grid navigation) -------------------------
// Outside inline editing, the table behaves like a desktop data grid: it's
// focusable, ↑/↓ move a dimmed "current row" cursor, Space toggles that row's
// selection, and Enter opens its full sheet. Inline editing owns its own keys on
// the live input, so this handler bails whenever `editing` is set, and it only
// acts when the grid container itself is focused (never when a row checkbox or
// editor has focus — those keep their native behaviour).
const activeRowId = ref<string | null>(null);
const gridEl = ref<HTMLElement | null>(null);

function focusGrid(): void {
  gridEl.value?.focus({ preventScroll: true });
}
/** Left click a row → make it the cursor and take grid focus, so ↑/↓ move the
 *  cursor and Space toggles its selection straight away. (The actions menu is on
 *  right click / the kebab, not here.) */
function onRowClick(id: string): void {
  activeRowId.value = id;
  focusGrid();
}
/** Move the cursor by `delta`, clamped to the filtered rows, keeping it in view.
 *  Starting fresh lands on the first (↓) or last (↑) row. */
function moveActive(delta: number): void {
  const rows = filtered.value;
  if (rows.length === 0) return;
  const cur = rows.findIndex((p) => p.id === activeRowId.value);
  const idx = cur < 0 ? (delta > 0 ? 0 : rows.length - 1) : cur + delta;
  activeRowId.value = rows[Math.min(Math.max(idx, 0), rows.length - 1)]!.id;
  void nextTick(() => {
    document
      .querySelector(`[data-row-id="${activeRowId.value}"]`)
      ?.scrollIntoView({ block: "nearest" });
  });
}
/** Landing on the grid with no cursor yet drops it on the first row. */
function onGridFocus(): void {
  if (!activeRowId.value && filtered.value.length) {
    activeRowId.value = filtered.value[0]!.id;
  }
}
function onGridKeydown(e: KeyboardEvent): void {
  // Inline editing owns its keys; a focused checkbox/button keeps native Space.
  if (editing.value || e.target !== gridEl.value) return;
  switch (e.key) {
    case "ArrowDown":
      e.preventDefault();
      moveActive(1);
      return;
    case "ArrowUp":
      e.preventDefault();
      moveActive(-1);
      return;
    case " ":
      if (!activeRowId.value) return;
      e.preventDefault(); // Space would otherwise scroll the page
      toggleRow(activeRowId.value, !isSelected(activeRowId.value));
      return;
    case "Enter":
      if (!activeRowId.value) return;
      e.preventDefault();
      openSheet(activeRowId.value);
      return;
  }
}

// ---- row action menu (⋮) ---------------------------------------------------
// The kebab at the end of a row opens a small menu — Editar ficha, mostrar/ocultar
// en TPV (the row's "disable"), Eliminar. Teleported to <body> like the combo
// popup so the table's overflow can't clip it, positioned under the button and
// dismissed by the backdrop, Escape, or scrolling.
const menuFor = ref<string | null>(null);
// Either `left` or `right` is set (the other null) so the menu can anchor from
// the kebab's right edge or open at a left-click's pointer, flipping when tight.
const menuRect = ref<{
  left: number | null;
  right: number | null;
  top: number;
} | null>(null);
const MENU_EST_H = 148;
const MENU_EST_W = 210;

/** The product whose menu is open, for the teleported menu's labels/actions. */
const menuProduct = computed<Product | null>(() =>
  menuFor.value
    ? (products.items.value.find((p) => p.id === menuFor.value) ?? null)
    : null,
);
// With 2+ rows selected the menu switches to the bulk actions (over the whole
// selection) under a "N seleccionados" header, instead of the single-row items.
const menuBulk = computed(() => selectedCount.value >= 2);
const menuStyle = computed<Record<string, string>>(() => {
  const r = menuRect.value;
  if (!r) return {};
  const s: Record<string, string> = { top: `${r.top}px` };
  if (r.left !== null) s.left = `${r.left}px`;
  if (r.right !== null) s.right = `${r.right}px`;
  return s;
});

/** Kebab menu: right-aligned under the button, flipped up when tight on space. */
function openButtonMenu(id: string, e: MouseEvent): void {
  if (menuFor.value === id) {
    closeMenu();
    return;
  }
  const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
  const below = r.bottom + MENU_EST_H <= window.innerHeight;
  menuRect.value = {
    left: null,
    right: window.innerWidth - r.right,
    top: below ? r.bottom + 6 : r.top - MENU_EST_H,
  };
  menuFor.value = id;
}
/** The same menu from a right click on the row, opened at the pointer (flipping
 *  left/up near the viewport edges so it always stays on screen). */
function openRowMenu(id: string, x: number, y: number): void {
  const openRight = x + MENU_EST_W <= window.innerWidth;
  const openDown = y + MENU_EST_H <= window.innerHeight;
  menuRect.value = {
    left: openRight ? x : null,
    right: openRight ? null : window.innerWidth - x,
    top: openDown ? y : y - MENU_EST_H,
  };
  menuFor.value = id;
}
/** Right click a row → the cursor moves there and the actions menu opens at the
 *  pointer (the browser's own context menu is suppressed). If a selection already
 *  exists and this row isn't part of it, add it — so the menu's bulk actions act
 *  on it too, matching what the user is pointing at. */
function onRowContextMenu(id: string, e: MouseEvent): void {
  e.preventDefault();
  activeRowId.value = id;
  if (!isSelected(id) && selectedCount.value > 0) toggleRow(id, true);
  openRowMenu(id, e.clientX, e.clientY);
}
function closeMenu(): void {
  menuFor.value = null;
  menuRect.value = null;
}

function menuEdit(p: Product): void {
  closeMenu();
  openSheet(p.id);
}
// Bulk variants for when the menu opens over a multi-selection — same actions as
// the top bar, just reached from the context menu.
function menuBulkVisible(visible: boolean): void {
  closeMenu();
  void bulkSetVisible(visible);
}
function menuBulkDelete(): void {
  closeMenu();
  void bulkDelete();
}
/** The row's "disable": flip visible_in_pos. The write invalidates ['products']
 *  on success, so the grid re-renders from cache — no in-place patch here. */
async function menuToggleVisible(p: Product): Promise<void> {
  closeMenu();
  flash.value = null;
  const r = await products.update(p.id, { visible_in_pos: !p.visible_in_pos });
  r.match(
    () => {},
    (e) => {
      flash.value = e.message;
    },
  );
}
async function menuDelete(p: Product): Promise<void> {
  closeMenu();
  if (
    !window.confirm(`¿Eliminar "${p.name}"? Esta acción no se puede deshacer.`)
  )
    return;
  flash.value = null;
  const r = await products.remove(p.id);
  r.match(
    () => {
      // The list re-renders via invalidation; here we only drop the deleted row
      // from the local selection set (not part of the query cache).
      const next = new Set(selected.value);
      next.delete(p.id);
      selected.value = next;
    },
    (e) => {
      flash.value = e.message;
    },
  );
}

// ---- bulk actions ----------------------------------------------------------
// Each acts on the selected-and-visible rows through the same update/remove path
// as the rest of the grid; every write invalidates ['products'] on success, so
// the grid re-renders from cache — the bulk paths only reconcile local selection.
async function bulkSetVisible(visible: boolean): Promise<void> {
  flash.value = null;
  const rows = selectedVisible.value;
  await Promise.all(
    rows.map((p) =>
      products.update(p.id, { visible_in_pos: visible }).then((r) =>
        r.match(
          () => {},
          (e) => {
            flash.value = e.message;
          },
        ),
      ),
    ),
  );
}

async function bulkDelete(): Promise<void> {
  const rows = selectedVisible.value;
  if (rows.length === 0) return;
  if (
    !window.confirm(
      `¿Eliminar ${rows.length} ${rows.length === 1 ? "producto" : "productos"}? Esta acción no se puede deshacer.`,
    )
  )
    return;
  flash.value = null;
  const removed = new Set<string>();
  await Promise.all(
    rows.map((p) =>
      products.remove(p.id).then((r) =>
        r.match(
          () => removed.add(p.id),
          (e) => {
            flash.value = e.message;
          },
        ),
      ),
    ),
  );
  if (removed.size === 0) return;
  // The list re-renders via invalidation; drop the removed ids from selection.
  const next = new Set(selected.value);
  for (const id of removed) next.delete(id);
  selected.value = next;
}

function categoryName(id: string): string {
  return categoryById.value.get(id)?.name ?? "—";
}
function stationName(id: string | null): string {
  return id == null ? "—" : (stationById.value.get(id) ?? "—");
}

function openSheet(id: string): void {
  void router.push(`/productos/${id}`);
}
function newProduct(): void {
  void router.push("/productos/nuevo");
}

// ---- inline editing --------------------------------------------------------
// Quick catalogue edits without leaving the grid, spreadsheet-style: double-click
// a cell to edit; Enter/Tab commit and walk to the next editable field (Shift for
// the previous one), wrapping at the ends so focus stays trapped in the grid; on a
// plain input the arrows step one cell in their direction (so you can edit a whole
// price column by holding ↓); the reference fields (categoría, IVA, estación, pase)
// are type-to-filter combos where ↑/↓ move the highlight and Enter/Tab pick the
// first/only match; estado is a checkbox (visible_in_pos) toggled with Space or a
// click — an 86'd product shows its badge read-only there instead. Escape discards;
// blur commits. Each field writes through the mock repo, then invalidates
// ['products'] so the list re-renders from cache (ticket 04 prefactor) — the walk
// (move → startEdit) runs synchronously against the current order before the
// refetch lands, so non-name edits keep the row put; a *name* edit re-sorts it
// into its new alphabetical position on the next tick. The full sheet — for the
// fields not shown here (SKU, alérgenos, colour, modificadores…) — opens from the
// row's ⤢ icon.

/** The grid's editable columns, in the order Enter walks them. Each is a plain
 *  text/money input, a `combo` — a type-to-filter box over a fixed option list
 *  (our faster stand-in for a native <select>) — or a `check` boolean toggled with
 *  Space/click. `visible_in_pos` is the estado column: its checkbox flips
 *  visible ⇄ oculto; an 86'd product shows the read-only "86" badge instead (the
 *  86 state is temporary and reverts at close, so it isn't a checkbox here). */
const EDITABLE_KEYS = [
  "name",
  "category_id",
  "price_cents",
  "tax_rate",
  "station_id",
  "course",
  "visible_in_pos",
] as const;
type EditableKey = (typeof EDITABLE_KEYS)[number];

type FieldKind = "text" | "money" | "combo" | "check";
const FIELD_KIND: Record<EditableKey, FieldKind> = {
  name: "text",
  category_id: "combo",
  price_cents: "money",
  tax_rate: "combo",
  station_id: "combo",
  course: "combo",
  visible_in_pos: "check",
};
function kindOf(key: EditableKey): FieldKind {
  return FIELD_KIND[key];
}

interface ComboOption {
  value: string;
  label: string;
}

/** The option list a combo field filters over (value = stored id/code, "" = the
 *  nullable "—"). Reads live reference data so new categorías/estaciones appear. */
function comboOptionsFor(key: EditableKey): ComboOption[] {
  switch (key) {
    case "category_id":
      return categories.items.value.map((c) => ({ value: c.id, label: c.name }));
    case "tax_rate":
      return TAX_RATES.map((r) => ({ value: String(r), label: `${r} %` }));
    case "station_id":
      return [
        { value: "", label: "—" },
        ...stations.items.value.map((s) => ({ value: s.id, label: s.name })),
      ];
    case "course":
      return COURSE_OPTIONS.map((o) => ({ value: o.value ?? "", label: o.label }));
    default:
      return [];
  }
}

/** A product's current stored value for a combo field, as the option `value`. */
function currentComboValue(p: Product, key: EditableKey): string {
  switch (key) {
    case "category_id":
      return p.category_id;
    case "tax_rate":
      return String(p.tax_rate);
    case "station_id":
      return p.station_id ?? "";
    case "course":
      return p.course ?? "";
    default:
      return "";
  }
}

/** Lowercase + strip accents, so "cocina" matches "Cocina" and "jamon" → "jamón". */
function norm(s: string): string {
  return s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
}

const editing = ref<{ rowId: string; key: EditableKey } | null>(null);
const buffer = ref("");
const editorEl = ref<HTMLInputElement | null>(null);
// Function ref (not a string ref): a string `ref` inside a v-for is collected
// into an array, but only one editor is ever mounted, so we just latch the live
// element and ignore the null unmount calls.
function setEditor(el: unknown): void {
  if (el instanceof HTMLInputElement) editorEl.value = el;
}
const flash = ref<string | null>(null);
// True only while Enter is programmatically moving focus to the next cell, so the
// old editor's blur doesn't also tear down edit mode mid-hop.
let navigating = false;

// ---- combo (type-to-filter) state ----
// `comboIndex` is the highlighted row of the *filtered* list; `comboTouched` gates
// filtering so opening a combo shows the whole list with the current value marked,
// and typing narrows it. `comboRect` positions the teleported dropdown.
const comboIndex = ref(0);
const comboTouched = ref(false);
const comboRect = ref<{ left: number; top: number; width: number } | null>(null);

const comboOptions = computed<ComboOption[]>(() =>
  editing.value && kindOf(editing.value.key) === "combo"
    ? comboOptionsFor(editing.value.key)
    : [],
);
const comboFiltered = computed<ComboOption[]>(() => {
  const opts = comboOptions.value;
  if (!comboTouched.value) return opts;
  const q = norm(buffer.value.trim());
  return q ? opts.filter((o) => norm(o.label).includes(q)) : opts;
});

function isEditing(rowId: string, key: EditableKey): boolean {
  return editing.value?.rowId === rowId && editing.value?.key === key;
}

/** The buffer's starting text for a plain (non-combo) cell. For a `check` cell the
 *  buffer is "1" (on) / "" (off), so the same commit path handles it. */
function initialBuffer(p: Product, key: EditableKey): string {
  switch (key) {
    case "name":
      return p.name;
    case "price_cents":
      return euros(p.price_cents);
    case "visible_in_pos":
      return p.visible_in_pos ? "1" : "";
    default:
      return "";
  }
}

function startEdit(rowId: string, key: EditableKey): void {
  const p = products.items.value.find((x) => x.id === rowId);
  if (!p || !cellEditable({ rowId, key })) return;
  flash.value = null;
  closeMenu(); // a double-click to edit dismisses the click-opened menu
  editing.value = { rowId, key };
  if (kindOf(key) === "combo") {
    comboTouched.value = false;
    const opts = comboOptionsFor(key);
    const idx = opts.findIndex((o) => o.value === currentComboValue(p, key));
    comboIndex.value = idx >= 0 ? idx : 0;
    buffer.value = opts[comboIndex.value]?.label ?? "";
  } else {
    buffer.value = initialBuffer(p, key);
  }
  void nextTick(() => {
    editorEl.value?.focus();
    // A checkbox has no text selection — select() would throw; text/money/combo
    // pre-select so typing replaces the current value.
    if (kindOf(key) !== "check") editorEl.value?.select();
    updateComboRect();
  });
}

/** The value a combo commits: the highlighted (first/only) filtered option, or
 *  null when nothing matches — in which case the cell keeps its current value. */
function resolveCombo(): string | null {
  const opts = comboFiltered.value;
  if (opts.length === 0) return null;
  return opts[Math.min(comboIndex.value, opts.length - 1)]!.value;
}

/** The buffer/combo value parsed into a one-field product patch, or null when the
 *  input is empty in a way we ignore (a blank name isn't a valid edit). */
function patchFor(key: EditableKey, raw: string): Partial<ProductFields> | null {
  switch (key) {
    case "name": {
      const s = raw.trim();
      return s ? { name: s } : null;
    }
    case "category_id":
      return raw ? { category_id: raw } : null;
    case "price_cents":
      return { price_cents: parseEuros(raw) };
    case "tax_rate":
      return { tax_rate: Number(raw) as TaxRate };
    case "station_id":
      return { station_id: raw === "" ? null : raw };
    case "course":
      return { course: raw === "" ? null : (raw as ProductCourse) };
    case "visible_in_pos":
      return { visible_in_pos: raw === "1" };
  }
}

/** Persist the current cell if it actually changed. Fire-and-forget: the write
 *  invalidates ['products'] on success, re-rendering the grid from cache. */
function commitCurrent(): void {
  const cur = editing.value;
  if (!cur) return;
  const p = products.items.value.find((x) => x.id === cur.rowId);
  if (!p) return;
  const raw = kindOf(cur.key) === "combo" ? resolveCombo() : buffer.value;
  if (raw == null) return; // combo with no match → leave the cell unchanged
  const patch = patchFor(cur.key, raw);
  if (!patch) return;
  const [k, v] = Object.entries(patch)[0]!;
  if (p[k as keyof Product] === v) return; // unchanged — no write
  void products.update(cur.rowId, patch).then((result) =>
    result.match(
      () => {},
      (e) => {
        flash.value = e.message;
      },
    ),
  );
}

// ---- combo interactions ----
/** Filter as the user types: mark touched (so filtering kicks in) and reset the
 *  highlight to the first match. */
function onComboInput(): void {
  comboTouched.value = true;
  comboIndex.value = 0;
}
/** Move the dropdown highlight, clamped to the filtered list. */
function comboMove(delta: number): void {
  const n = comboFiltered.value.length;
  if (n === 0) return;
  comboIndex.value = Math.min(Math.max(comboIndex.value + delta, 0), n - 1);
}
/** Mouse pick (mousedown.prevent keeps the input focused so blur doesn't race). */
function pickOption(i: number): void {
  comboIndex.value = i;
  commitCurrent();
  closeEditor();
}
/** Anchor the teleported dropdown under the live editor; cleared when not on a
 *  combo. Recomputed on open and on scroll/resize so it tracks the cell. */
function updateComboRect(): void {
  const cur = editing.value;
  if (cur && kindOf(cur.key) === "combo" && editorEl.value) {
    const r = editorEl.value.getBoundingClientRect();
    comboRect.value = { left: r.left, top: r.bottom + 2, width: r.width };
  } else {
    comboRect.value = null;
  }
}

// ---- check (boolean) interactions ----
// The estado checkbox is the editor a check cell swaps to (double-click or Tab in,
// like every other cell — outside edit mode the cell shows the Visible/Oculto
// badge). A change — a click or a native Space press — commits the new value
// straight away; editing stays on the cell so the grid walk continues from here.
/** Persist a checkbox toggle immediately (from a click or a native Space press). */
function onCheckToggle(rowId: string, e: Event): void {
  const checked = (e.target as HTMLInputElement).checked;
  editing.value = { rowId, key: "visible_in_pos" };
  buffer.value = checked ? "1" : "";
  commitCurrent();
}

// The editable cells form a grid we walk by (row, column). `next`/`prev` are the
// Tab/Enter reading order (across a row, then down; wrapping at the ends so focus
// stays trapped in the grid while editing). The four arrows step one cell in their
// direction and stop at the edge.
type Direction = "next" | "prev" | "up" | "down" | "left" | "right";

/** Whether a cell can be edited. Every column is editable except the estado
 *  checkbox on an 86'd row, which is a read-only badge (86 is temporary). */
function cellEditable(cell: { rowId: string; key: EditableKey }): boolean {
  if (cell.key !== "visible_in_pos") return true;
  const p = products.items.value.find((x) => x.id === cell.rowId);
  return !!p && productState(p) !== "eighty_sixed";
}

/** The immediate neighbour of `cur` in `dir`, or null when an arrow hits the edge.
 *  next/prev never return null — they wrap, keeping the walk inside the grid. */
function step(
  cur: { rowId: string; key: EditableKey },
  dir: Direction,
): { rowId: string; key: EditableKey } | null {
  const rows = filtered.value;
  const nCols = EDITABLE_KEYS.length;
  const r = rows.findIndex((p) => p.id === cur.rowId);
  const c = EDITABLE_KEYS.indexOf(cur.key);
  if (r < 0) return null;
  const at = (row: number, col: number) => ({ rowId: rows[row]!.id, key: EDITABLE_KEYS[col]! });
  switch (dir) {
    case "next": {
      let nc = c + 1;
      let nr = r;
      if (nc >= nCols) {
        nc = 0;
        nr = r + 1;
      }
      if (nr >= rows.length) {
        nr = 0; // wrap to the first cell
        nc = 0;
      }
      return at(nr, nc);
    }
    case "prev": {
      let nc = c - 1;
      let nr = r;
      if (nc < 0) {
        nc = nCols - 1;
        nr = r - 1;
      }
      if (nr < 0) {
        nr = rows.length - 1; // wrap to the last cell
        nc = nCols - 1;
      }
      return at(nr, nc);
    }
    case "down":
      return r + 1 < rows.length ? at(r + 1, c) : null;
    case "up":
      return r - 1 >= 0 ? at(r - 1, c) : null;
    case "right":
      return c + 1 < nCols ? at(r, c + 1) : null;
    case "left":
      return c - 1 >= 0 ? at(r, c - 1) : null;
  }
}

/** The next *editable* cell from `cur` in `dir`, stepping past read-only cells (an
 *  86'd estado checkbox). null when an arrow runs off the grid; next/prev always
 *  land, since the name column is editable in every row. */
function targetCell(
  cur: { rowId: string; key: EditableKey },
  dir: Direction,
): { rowId: string; key: EditableKey } | null {
  let cell = step(cur, dir);
  let guard = filtered.value.length * EDITABLE_KEYS.length + 1;
  while (cell && !cellEditable(cell) && guard-- > 0) {
    cell = step(cell, dir);
  }
  return cell && cellEditable(cell) ? cell : null;
}

/** Commit the current cell and move to the cell in `dir`. On an arrow that hits
 *  the grid edge (no target) we keep editing the current cell. */
function move(dir: Direction): void {
  const cur = editing.value;
  if (!cur) return;
  commitCurrent();
  const target = targetCell(cur, dir);
  if (!target) return; // edge — stay put
  navigating = true;
  startEdit(target.rowId, target.key);
  void nextTick(() => {
    navigating = false;
  });
}

/** Caret probes so arrow-left/right only leave the cell from the text edge —
 *  in the middle of the value the arrows move the caret, as usual. */
function atInputStart(el: EventTarget | null): boolean {
  return el instanceof HTMLInputElement && el.selectionStart === 0 && el.selectionEnd === 0;
}
function atInputEnd(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLInputElement)) return false;
  const end = el.value.length;
  return el.selectionStart === end && el.selectionEnd === end;
}

/** One handler for every editor: Enter/Tab (and their Shift forms) walk the grid
 *  — for a combo they first pick the highlighted option. On a combo, ↑/↓ move the
 *  dropdown highlight; on a plain input they step a grid row, and ←/→ leave the
 *  cell only from the text edge. Escape discards. */
function onEditorKeydown(e: KeyboardEvent): void {
  const el = e.target;
  const kind = editing.value ? kindOf(editing.value.key) : null;
  const isCombo = kind === "combo";
  // A checkbox has no caret, so ←/→ always leave the cell (there's no text to
  // step through). Space is left to the native checkbox, which toggles and fires
  // `change` → onCheckToggle.
  const isCheck = kind === "check";
  switch (e.key) {
    case "Escape":
      e.preventDefault();
      onEscape();
      return;
    case "Enter":
    case "Tab":
      e.preventDefault();
      move(e.shiftKey ? "prev" : "next");
      return;
    case "ArrowDown":
      e.preventDefault();
      if (isCombo) comboMove(1);
      else move("down");
      return;
    case "ArrowUp":
      e.preventDefault();
      if (isCombo) comboMove(-1);
      else move("up");
      return;
    case "ArrowRight":
      if (isCheck || (!isCombo && atInputEnd(el))) {
        e.preventDefault();
        move("right");
      }
      return;
    case "ArrowLeft":
      if (isCheck || (!isCombo && atInputStart(el))) {
        e.preventDefault();
        move("left");
      }
      return;
  }
}

/** Leave edit mode and dismiss the combo dropdown. */
function closeEditor(): void {
  editing.value = null;
  comboRect.value = null;
}

function onBlur(): void {
  if (navigating) return; // hopping to the next cell — keep editing
  commitCurrent();
  closeEditor();
}

function onEscape(): void {
  closeEditor(); // discard the buffer
}
</script>

<template>
  <ScreenPanel title="Productos">
    <!-- Title + live count, in place of the plain-text navbar title. -->
    <template #title>
      <span class="pnl-name">Productos</span>
      <span class="pnl-count">{{ countText }}</span>
    </template>

    <!-- Navbar right — the local search box (was the shared shell topbar, #5)
         and the primary "+ Nuevo producto" action. -->
    <template #actions>
      <UInput
        v-model="search"
        icon="i-lucide-search"
        placeholder="Buscar productos"
        size="sm"
        class="search-input"
      />
      <UButton icon="i-lucide-plus" color="primary" @click="newProduct">
        Nuevo producto
      </UButton>
    </template>

    <!-- Sub-toolbar — the category filter pills and, pinned right, the bulk bar
         (only while ≥1 visible row is selected). -->
    <template #toolbar>
      <div class="toolbar">
        <div class="filters">
          <button
            class="fpill"
            :aria-selected="selectedCat === null"
            @click="selectedCat = null"
          >
            Todas
          </button>
          <button
            v-for="cat in categories.items.value"
            :key="cat.id"
            class="fpill"
            :aria-selected="selectedCat === cat.id"
            @click="selectedCat = cat.id"
          >
            {{ cat.name }}
          </button>
        </div>

        <div v-if="selectedCount" class="bulkbar">
          <span class="bulk-count">
            {{ selectedCount }} seleccionado{{ selectedCount === 1 ? "" : "s" }}
          </span>
          <button class="bulk-btn" @click="bulkSetVisible(true)">
            Mostrar en TPV
          </button>
          <button class="bulk-btn" @click="bulkSetVisible(false)">
            Ocultar en TPV
          </button>
          <button class="bulk-btn danger" @click="bulkDelete">Eliminar</button>
          <button
            class="bulk-clear"
            title="Quitar selección"
            aria-label="Quitar selección"
            @click="clearSelection"
          >
            ✕
          </button>
        </div>
      </div>
    </template>

    <section class="list-view">
      <div v-if="flash" class="flash" role="alert">{{ flash }}</div>

    <div
      ref="gridEl"
      class="tablewrap"
      tabindex="0"
      @keydown="onGridKeydown"
      @focus="onGridFocus"
    >
      <table>
        <!-- Fixed column widths: with table-layout:fixed the columns don't
             resize when a cell swaps its text for a wider input, so editing a
             cell never shifts the grid sideways. -->
        <colgroup>
          <col style="width: 36px" />
          <col style="width: 26%" />
          <col style="width: 13%" />
          <col style="width: 10%" />
          <col style="width: 8%" />
          <col style="width: 16%" />
          <col style="width: 11%" />
          <col style="width: 12%" />
          <col style="width: 44px" />
        </colgroup>
        <thead>
          <tr>
            <th class="select-th">
              <input
                type="checkbox"
                class="head-check"
                :checked="allSelected"
                :indeterminate.prop="someSelected"
                aria-label="Seleccionar todos"
                @change="toggleAll(($event.target as HTMLInputElement).checked)"
              />
            </th>
            <th>Producto</th>
            <th>Categoría</th>
            <th class="r">Precio</th>
            <th class="r">IVA</th>
            <th>Estación</th>
            <th>Pase</th>
            <th class="estado-th">Estado</th>
            <th class="c" aria-label="Ficha" />
          </tr>
        </thead>
        <tbody>
          <tr v-if="filtered.length === 0">
            <td class="empty" colspan="9">
              No hay productos que coincidan.
            </td>
          </tr>
          <tr
            v-for="p in filtered"
            :key="p.id"
            :data-row-id="p.id"
            :class="{ 'row-selected': isSelected(p.id), 'row-active': activeRowId === p.id }"
            @click="onRowClick(p.id)"
            @contextmenu="onRowContextMenu(p.id, $event)"
            @mouseenter="activeRowId = p.id"
          >
            <!-- Fila: checkbox de selección (oculto hasta hover; visible si está
                 marcado). No entra en la rejilla de edición inline. Doble clic en
                 la celda abre la ficha completa. -->
            <td
              class="select-cell"
              title="Doble clic para abrir la ficha"
              @dblclick="openSheet(p.id)"
            >
              <input
                type="checkbox"
                class="row-check"
                :checked="isSelected(p.id)"
                :aria-label="`Seleccionar ${p.name}`"
                @change="toggleRow(p.id, ($event.target as HTMLInputElement).checked)"
              />
            </td>

            <!-- Producto (nombre) -->
            <td class="edit" title="Doble clic para editar" @dblclick="startEdit(p.id, 'name')">
              <div class="cell-name">
                <span
                  class="swatch-dot"
                  :style="{ background: p.button_color ?? 'var(--line-strong)' }"
                />
                <input
                  v-if="isEditing(p.id, 'name')"
                  :ref="setEditor"
                  v-model="buffer"
                  class="cell-input"
                  type="text"
                @keydown="onEditorKeydown"
                  @blur="onBlur"
                />
                <span v-else class="p-name">{{ p.name }}</span>
              </div>
            </td>

            <!-- Categoría -->
            <td class="edit" title="Doble clic para editar" @dblclick="startEdit(p.id, 'category_id')">
              <input
                v-if="isEditing(p.id, 'category_id')"
                :ref="setEditor"
                v-model="buffer"
                class="cell-input"
                type="text"
                autocomplete="off"
                @keydown="onEditorKeydown"
                @input="onComboInput"
                @blur="onBlur"
              />
              <span v-else class="p-cat">{{ categoryName(p.category_id) }}</span>
            </td>

            <!-- Precio -->
            <td class="edit r num" title="Doble clic para editar" @dblclick="startEdit(p.id, 'price_cents')">
              <input
                v-if="isEditing(p.id, 'price_cents')"
                :ref="setEditor"
                v-model="buffer"
                class="cell-input r"
                type="text"
                inputmode="decimal"
                @keydown="onEditorKeydown"
                @blur="onBlur"
              />
              <template v-else>{{ euros(p.price_cents) }} €</template>
            </td>

            <!-- IVA -->
            <td class="edit r num" title="Doble clic para editar" @dblclick="startEdit(p.id, 'tax_rate')">
              <input
                v-if="isEditing(p.id, 'tax_rate')"
                :ref="setEditor"
                v-model="buffer"
                class="cell-input"
                type="text"
                autocomplete="off"
                @keydown="onEditorKeydown"
                @input="onComboInput"
                @blur="onBlur"
              />
              <template v-else>{{ p.tax_rate }} %</template>
            </td>

            <!-- Estación -->
            <td class="edit" title="Doble clic para editar" @dblclick="startEdit(p.id, 'station_id')">
              <input
                v-if="isEditing(p.id, 'station_id')"
                :ref="setEditor"
                v-model="buffer"
                class="cell-input"
                type="text"
                autocomplete="off"
                @keydown="onEditorKeydown"
                @input="onComboInput"
                @blur="onBlur"
              />
              <template v-else>{{ stationName(p.station_id) }}</template>
            </td>

            <!-- Pase -->
            <td class="edit" title="Doble clic para editar" @dblclick="startEdit(p.id, 'course')">
              <input
                v-if="isEditing(p.id, 'course')"
                :ref="setEditor"
                v-model="buffer"
                class="cell-input"
                type="text"
                autocomplete="off"
                @keydown="onEditorKeydown"
                @input="onComboInput"
                @blur="onBlur"
              />
              <template v-else>{{ courseLabel(p.course) }}</template>
            </td>

            <!-- Estado — visible_in_pos. Fuera de edición muestra el badge
                 (Visible/Oculto), como el resto de celdas muestran su valor; al
                 editar (doble clic o Tab) aparece solo el checkbox, que se marca
                 con Espacio o clic. Un producto 86 muestra su badge de solo
                 lectura: el 86 es temporal (se restablece al cierre) y se
                 gestiona en la ficha. -->
            <td
              class="edit estado-cell"
              title="Doble clic para editar"
              @dblclick="startEdit(p.id, 'visible_in_pos')"
            >
              <span
                v-if="productState(p) === 'eighty_sixed'"
                class="pill eightysix"
              >
                {{ stateBadge("eighty_sixed").label }}
              </span>
              <input
                v-else-if="isEditing(p.id, 'visible_in_pos')"
                :ref="setEditor"
                type="checkbox"
                class="cell-check"
                :checked="buffer === '1'"
                :aria-label="buffer === '1' ? 'Visible en el TPV' : 'Oculto en el TPV'"
                @change="onCheckToggle(p.id, $event)"
                @keydown="onEditorKeydown"
                @blur="onBlur"
              />
              <span v-else class="pill" :class="stateBadge(productState(p)).kind">
                {{ stateBadge(productState(p)).label }}
              </span>
            </td>

            <!-- Menú de acciones (⋮) — aparece solo al pasar por encima o en la
                 fila actual (teclado). El mismo menú se abre con clic derecho
                 sobre la fila. -->
            <td class="c">
              <button
                class="row-menu-btn"
                :class="{ open: menuFor === p.id }"
                title="Acciones"
                aria-label="Acciones"
                aria-haspopup="menu"
                @click.stop="openButtonMenu(p.id, $event)"
              >
                ⋮
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- combo dropdown — teleported to <body> so the table's overflow can't clip
         it, and positioned under the live editor via comboRect. -->
    <Teleport to="body">
      <ul
        v-if="comboRect && comboFiltered.length"
        class="combo-pop"
        :style="{
          left: comboRect.left + 'px',
          top: comboRect.top + 'px',
          width: comboRect.width + 'px',
        }"
      >
        <li
          v-for="(o, i) in comboFiltered"
          :key="o.value"
          class="combo-opt"
          :class="{ active: i === comboIndex }"
          @mousedown.prevent="pickOption(i)"
        >
          {{ o.label }}
        </li>
      </ul>
    </Teleport>

    <!-- row action menu (⋮) — teleported to <body> so the table's overflow can't
         clip it. A full-viewport backdrop closes it on any outside click; the
         menu itself sits at the anchor (kebab) or the pointer (row click). -->
    <Teleport to="body">
      <div v-if="menuProduct" class="menu-backdrop" @click="closeMenu" @contextmenu.prevent="closeMenu">
        <ul class="row-menu" role="menu" :style="menuStyle" @click.stop>
          <!-- Con varias filas seleccionadas: acciones en bloque + cabecera. -->
          <template v-if="menuBulk">
            <li class="menu-title" role="presentation">
              {{ selectedCount }} seleccionados
            </li>
            <li class="sep" role="separator" />
            <li role="menuitem" @click="menuBulkVisible(true)">
              Mostrar en TPV
            </li>
            <li role="menuitem" @click="menuBulkVisible(false)">
              Ocultar en TPV
            </li>
            <li class="sep" role="separator" />
            <li role="menuitem" class="danger" @click="menuBulkDelete()">
              Eliminar {{ selectedCount }} productos
            </li>
          </template>
          <!-- Una sola fila: acciones sobre ese producto. -->
          <template v-else>
            <li role="menuitem" @click="menuEdit(menuProduct)">Editar ficha</li>
            <li role="menuitem" @click="menuToggleVisible(menuProduct)">
              {{ menuProduct.visible_in_pos ? "Ocultar en TPV" : "Mostrar en TPV" }}
            </li>
            <li class="sep" role="separator" />
            <li role="menuitem" class="danger" @click="menuDelete(menuProduct)">
              Eliminar
            </li>
          </template>
        </ul>
      </div>
    </Teleport>
    </section>
  </ScreenPanel>
</template>

<style scoped>
/* Ported from the proto list view; tokens come from @repo/ui. The header/toolbar
   chrome now lives in the ScreenPanel navbar (#5/#8), so the body is just the
   grid — it needs its own padding, since the panel body slot is flush. */
.list-view {
  padding: 20px 24px 28px;
}

/* Navbar title slot: the screen name + the live "N de M productos" count. */
.pnl-name {
  font-weight: 800;
  letter-spacing: -0.02em;
}
.pnl-count {
  margin-left: 10px;
  font-size: 13px;
  font-weight: 500;
  color: var(--muted);
}

/* Local search box in the navbar #actions slot. */
.search-input {
  width: 220px;
}

/* Filters + bulk-action bar share the sub-toolbar row. */
.toolbar {
  display: flex;
  align-items: center;
  gap: 14px;
  width: 100%;
}
.filters {
  display: flex;
  gap: 7px;
  flex: 1;
  min-width: 0;
  flex-wrap: wrap;
}

/* Bulk-action bar — pinned right, same height as the filter pills. */
.bulkbar {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 6px;
  flex: none;
}
.bulk-count {
  font-size: 13px;
  font-weight: 700;
  color: var(--muted);
  margin-right: 2px;
  white-space: nowrap;
}
.bulk-btn {
  border: 1px solid var(--line);
  background: var(--panel);
  border-radius: 8px;
  padding: 7px 12px;
  cursor: pointer;
  font-size: 13px;
  font-weight: 600;
  color: var(--ink);
  font-family: inherit;
  white-space: nowrap;
}
.bulk-btn:hover {
  border-color: var(--line-strong);
  background: var(--panel-2);
}
.bulk-btn.danger {
  color: var(--danger);
  border-color: color-mix(in srgb, var(--danger) 30%, var(--line));
}
.bulk-btn.danger:hover {
  background: var(--danger-soft);
  border-color: color-mix(in srgb, var(--danger) 45%, var(--line));
}
.bulk-clear {
  border: none;
  background: transparent;
  color: var(--faint);
  cursor: pointer;
  font-size: 14px;
  line-height: 1;
  padding: 6px 8px;
  border-radius: 8px;
  font-family: inherit;
}
.bulk-clear:hover {
  color: var(--ink);
  background: var(--panel-2);
}
.fpill {
  border: 1px solid var(--line);
  background: var(--panel);
  border-radius: 999px;
  padding: 7px 14px;
  cursor: pointer;
  font-size: 13px;
  font-weight: 600;
  color: var(--muted);
  font-family: inherit;
}
.fpill:hover {
  border-color: var(--line-strong);
}
.fpill[aria-selected="true"] {
  background: var(--ink);
  color: var(--bg);
  border-color: var(--ink);
}

.tablewrap {
  /* dimmed accent for the keyboard/hover row cursor's ring */
  --cursor-ring: color-mix(in srgb, var(--accent) 45%, transparent);
  border: 1px solid var(--line);
  border-radius: var(--radius);
  overflow: hidden;
  background: var(--panel);
}
.tablewrap:focus,
.tablewrap:focus-visible {
  /* the row cursor is the focus indicator; no ring around the whole table */
  outline: none;
}
table {
  width: 100%;
  border-collapse: collapse;
  table-layout: fixed;
}
/* fixed layout can't let text spill its column — clip long cells with an ellipsis */
tbody td {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
thead th {
  text-align: left;
  font-size: 11px;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--faint);
  font-weight: 700;
  padding: 11px 16px;
  border-bottom: 1px solid var(--line);
  background: var(--panel-2);
}
thead th.r,
tbody td.r {
  text-align: right;
}
tbody td {
  /* Fixed row height + vertical centering: an inline editor (taller than plain
     text) then swaps in without changing the row height, so nothing below hops. */
  height: 46px;
  padding: 0 16px;
  border-bottom: 1px solid var(--line);
  font-size: 14px;
  vertical-align: middle;
}
thead th.c,
tbody td.c {
  width: 44px;
  text-align: center;
  padding-left: 6px;
  padding-right: 10px;
}
/* selection column — narrow, centred; row checkbox reveals on hover */
thead th.select-th,
tbody td.select-cell {
  width: 36px;
  text-align: center;
  padding-left: 10px;
  padding-right: 0;
}
.head-check,
.row-check {
  width: 15px;
  height: 15px;
  margin: 0;
  cursor: pointer;
  accent-color: var(--accent);
  vertical-align: middle;
}
/* the row box stays out of sight until you hover the row or it's checked */
.row-check {
  opacity: 0;
  transition: opacity 0.1s ease;
}
tbody tr:hover .row-check,
tbody tr.row-active .row-check,
.row-check:checked,
.row-check:focus-visible {
  opacity: 1;
}
tbody td.edit {
  cursor: cell;
}
tbody tr:last-child td {
  border-bottom: none;
}
/* hover and the keyboard cursor are one and the same "current row": both tint
   the row and, below, draw the dimmed ring. */
tbody tr:hover td,
tbody tr.row-active > td {
  background: var(--panel-2);
}
/* a selected row keeps a faint accent tint, even while it's the current row —
   subtle, so a big selection doesn't wash the grid in colour */
tbody tr.row-selected td,
tbody tr.row-selected:hover td,
tbody tr.row-selected.row-active > td {
  background: color-mix(in srgb, var(--accent-soft) 45%, var(--panel));
}
/* the current row (hovered or keyboard-focused) gets a dimmed ring, drawn with
   inset shadows so it works with border-collapse — a border on a <tr> doesn't. */
tbody tr.row-active > td {
  box-shadow:
    inset 0 1px 0 var(--cursor-ring),
    inset 0 -1px 0 var(--cursor-ring);
}
tbody tr.row-active > td:first-child {
  box-shadow:
    inset 1px 0 0 var(--cursor-ring),
    inset 0 1px 0 var(--cursor-ring),
    inset 0 -1px 0 var(--cursor-ring);
}
tbody tr.row-active > td:last-child {
  box-shadow:
    inset -1px 0 0 var(--cursor-ring),
    inset 0 1px 0 var(--cursor-ring),
    inset 0 -1px 0 var(--cursor-ring);
}
tbody td.empty {
  cursor: default;
  text-align: center;
  color: var(--faint);
  padding: 28px 16px;
}
tbody tr:hover td.empty {
  background: transparent;
}
.p-name {
  font-weight: 650;
}
.p-cat {
  font-size: 12px;
  color: var(--faint);
}
.num {
  font-variant-numeric: tabular-nums;
}
.pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  font-weight: 650;
  padding: 3px 9px;
  border-radius: 999px;
  border: 1px solid var(--line);
  color: var(--muted);
  background: var(--panel-2);
}
.pill.on {
  color: var(--accent);
  border-color: color-mix(in srgb, var(--accent) 35%, var(--line));
  background: var(--accent-soft);
}
.pill.off {
  color: var(--faint);
}
.pill.eightysix {
  color: var(--danger);
  border-color: color-mix(in srgb, var(--danger) 40%, var(--line));
  background: var(--danger-soft);
}
.swatch-dot {
  width: 10px;
  height: 10px;
  border-radius: 3px;
  display: inline-block;
  vertical-align: middle;
  margin-right: 7px;
}

/* Keep the name's swatch + editor on one line (a full-width input would
   otherwise wrap below the dot and grow the row). */
.cell-name {
  display: flex;
  align-items: center;
  min-width: 0;
}
.cell-name .cell-input {
  flex: 1;
}
.cell-name .p-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* inline editors — box-border and shorter than the row, so swapping text ⇄ editor
   never changes the row's height (the cell is a fixed 46px, centered). */
.cell-input {
  box-sizing: border-box;
  font: inherit;
  font-size: 14px;
  width: 100%;
  min-width: 0;
  height: 32px;
  padding: 0 8px;
  border-radius: 7px;
  border: 1px solid var(--accent);
  background: var(--bg);
  color: inherit;
}
.cell-input:focus {
  outline: none;
}
input.cell-input.r {
  text-align: right;
  font-variant-numeric: tabular-nums;
}
/* estado boolean cell — the Visible/Oculto badge, swapped for a bare checkbox
   while editing (Space or click toggles visible_in_pos). Header + cell are centred
   so the badge and the checkbox share the same spot (no jump on edit). */
.estado-th {
  text-align: center;
}
.estado-cell {
  cursor: cell;
  text-align: center;
}
.cell-check {
  display: inline-block;
  width: 17px;
  height: 17px;
  margin: 0;
  cursor: pointer;
  accent-color: var(--accent);
}
.cell-check:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
  border-radius: 4px;
}
/* combo (type-to-filter) dropdown — teleported to <body>, so it's positioned
   with fixed coords and can't be clipped by the table's overflow. */
.combo-pop {
  position: fixed;
  z-index: 80;
  margin: 0;
  padding: 4px;
  list-style: none;
  /* the anchor sets the left edge / a sensible floor; narrow columns (IVA, Pase)
     still show full option labels rather than truncating them. */
  min-width: 160px;
  max-height: 240px;
  overflow-y: auto;
  background: var(--panel);
  border: 1px solid var(--line-strong);
  border-radius: 9px;
  box-shadow: 0 18px 40px -18px color-mix(in srgb, var(--ink) 60%, transparent);
}
.combo-opt {
  padding: 7px 10px;
  border-radius: 6px;
  font-size: 14px;
  cursor: pointer;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.combo-opt.active {
  background: var(--accent-soft);
  color: var(--accent);
  font-weight: 650;
}

/* row action — the ⋮ kebab that opens the actions menu. Hidden until the row is
   the current one (hovered or keyboard-focused) or its menu is open, like the
   selection checkbox. */
.row-menu-btn {
  border: 1px solid transparent;
  background: transparent;
  color: var(--muted);
  cursor: pointer;
  font-size: 18px;
  line-height: 1;
  padding: 2px 7px;
  border-radius: 8px;
  font-family: inherit;
  opacity: 0;
  transition: opacity 0.1s ease;
}
tbody tr:hover .row-menu-btn,
tbody tr.row-active .row-menu-btn,
.row-menu-btn.open,
.row-menu-btn:focus-visible {
  opacity: 1;
}
.row-menu-btn:hover,
.row-menu-btn.open {
  border-color: var(--line);
  background: var(--panel);
  color: var(--ink);
}

/* teleported actions menu + its click-away backdrop */
.menu-backdrop {
  position: fixed;
  inset: 0;
  z-index: 90;
}
.row-menu {
  position: fixed;
  z-index: 91;
  margin: 0;
  padding: 5px;
  list-style: none;
  min-width: 190px;
  background: var(--panel);
  border: 1px solid var(--line-strong);
  border-radius: 10px;
  box-shadow: 0 18px 40px -18px color-mix(in srgb, var(--ink) 60%, transparent);
}
.row-menu li {
  padding: 8px 11px;
  border-radius: 7px;
  font-size: 14px;
  cursor: pointer;
  color: var(--ink);
  white-space: nowrap;
}
.row-menu li:hover {
  background: var(--panel-2);
}
.row-menu li.menu-title {
  padding: 6px 11px 4px;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--faint);
  cursor: default;
}
.row-menu li.menu-title:hover {
  background: transparent;
}
.row-menu li.danger {
  color: var(--danger);
}
.row-menu li.danger:hover {
  background: var(--danger-soft);
}
.row-menu li.sep {
  height: 1px;
  margin: 5px 6px;
  padding: 0;
  background: var(--line);
  cursor: default;
}
.row-menu li.sep:hover {
  background: var(--line);
}

.flash {
  margin-bottom: 12px;
  font-size: 13px;
  color: var(--danger);
  background: var(--danger-soft);
  border: 1px solid color-mix(in srgb, var(--danger) 30%, var(--line));
  border-radius: 8px;
  padding: 9px 12px;
}
</style>
