// The floor designer's ViewModel (MVVM) — ticket 05's bespoke feature plus the
// Figma-style Sala editor (tool modes, zoom, multi-select, align/distribute).
//   view  ->  this view-model  ->  use-case (delete) / repository (writes)  ->  mock
// It owns the editor's UI state (active zone, tool, zoom, the selection Set, the
// working tables, dirty) and coordinates the domain: geometry value-objects apply
// on every gesture and alignment op, so the `.vue` stays a thin binding. Deletes
// go through the `RemoveTable` use-case (no-delete-mid-service); every other edit
// persists straight through `floorRepository`.
//
// Tables are local working copies, mutated live during a gesture for smooth
// tracking; committed geometry is written back on release (and immediately for
// inspector edits / add / align / delete), so it round-trips through the mock.
import { computed, ref } from "vue";
import {
  floorRepository,
  productRepository,
  removeTable as removeTableUseCase,
} from "../../../../di/container";
import type {
  Table,
  TableCreate,
  TableShape,
  Zone,
  ZoneUpdate,
} from "../../domain/model/floor";
import type { Product } from "../../../products/domain/model/product";
import {
  GRID,
  align,
  clamp,
  clampGroupShift,
  clampPosition,
  clampSize,
  defaultSize,
  distribute,
  nextCode,
  placeNew,
  rectsOverlap,
  snapRotation,
  squareBox,
  zoneBounds,
  zonePrefix,
  type AlignKind,
  type DistributeAxis,
  type Rect,
} from "../../domain/model/geometry";
import { usePrinters } from "../../../../generated/printers/usePrinters";
import { useTariffs } from "../../../../generated/tariffs/useTariffs";

/** The active canvas tool — pointer/select vs hand/pan (like Figma). */
export type Tool = "select" | "hand";

/** One zone tab in the selector, with its live table count. */
export interface ZoneTab {
  id: string;
  name: string;
  count: number;
}

/** A printer choice in the inspector; `id: null` is "route by product" (auto). */
export interface PrinterOption {
  id: string | null;
  name: string;
}

const AUTO_PRINTER: PrinterOption = {
  id: null,
  name: "Automática (por producto)",
};

/** A tariff choice in the inspector; `id: null` = inherit the zone's tariff (and
 *  if the zone has none, the base price on each product). */
export interface TariffOption {
  id: string | null;
  name: string;
}

const INHERIT_TARIFF: TariffOption = {
  id: null,
  name: "Hereda de la zona",
};

/** A tariff choice for a *zone*; `id: null` = the base price on each product
 *  (a zone has nothing to inherit from). */
const BASE_TARIFF: TariffOption = {
  id: null,
  name: "Precio base",
};

const MAX_SEATS = 20;
const CODE_MAX = 6;
export const ZOOM_MIN = 0.25;
export const ZOOM_MAX = 2;
export const ZOOM_LEVELS = [0.5, 0.75, 1, 1.5, 2];

export function useFloorDesigner() {
  const zones = ref<Zone[]>([]);
  const tables = ref<Table[]>([]); // working copies across all zones
  const products = ref<Product[]>([]); // the catalog, for the cubiertos picker
  const activeZoneId = ref<string>("");
  const selectedIds = ref<Set<string>>(new Set());
  const tool = ref<Tool>("select");
  const zoom = ref(1);
  const viewport = ref({ w: 0, h: 0 }); // canvas-wrap client size, set by the view
  const dirty = ref(false);
  const loading = ref(true);
  const error = ref<string | null>(null);

  const printers = usePrinters();
  const tariffs = useTariffs();

  async function load(): Promise<void> {
    loading.value = true;
    error.value = null;

    const zoneResult = await floorRepository.getZones();
    zoneResult.match(
      (list) => {
        zones.value = [...list].sort((a, b) => a.sort - b.sort);
      },
      (e) => {
        error.value = e.message;
      },
    );

    const tableResult = await floorRepository.getTables();
    tableResult.match(
      (list) => {
        tables.value = list.map((t) => ({ ...t }));
      },
      (e) => {
        error.value = e.message;
      },
    );

    const productResult = await productRepository.getAll();
    productResult.match(
      (list) => {
        products.value = [...list].sort((a, b) => a.name.localeCompare(b.name, "es"));
      },
      (e) => {
        error.value = e.message;
      },
    );

    await Promise.all([printers.list(), tariffs.list()]);
    if (!activeZoneId.value) activeZoneId.value = zones.value[0]?.id ?? "";
    loading.value = false;
  }

  // ----- derived state -----
  const activeZone = computed(
    () => zones.value.find((z) => z.id === activeZoneId.value) ?? null,
  );
  /** The zone's nominal "room" size — used for zoom-to-fit and the seed. */
  const bounds = computed(() => zoneBounds(activeZoneId.value));
  const zoneTables = computed(() =>
    tables.value.filter((t) => t.zone_id === activeZoneId.value),
  );
  /**
   * The editable floor — the whole visible canvas is editable, so tables can be
   * placed anywhere on it. It is the largest of: the room, the visible viewport
   * (in natural coords, so it fills 100% of the container at the current zoom),
   * and the extent of the existing tables (so none can be stranded out of range).
   */
  const editBounds = computed(() => {
    const room = bounds.value;
    const z = zoom.value || 1;
    let extW = 0;
    let extH = 0;
    for (const t of zoneTables.value) {
      extW = Math.max(extW, t.x + t.w);
      extH = Math.max(extH, t.y + t.h);
    }
    return {
      w: Math.max(room.w, viewport.value.w / z, extW),
      h: Math.max(room.h, viewport.value.h / z, extH),
    };
  });
  const zoneTabs = computed<ZoneTab[]>(() =>
    zones.value.map((z) => ({
      id: z.id,
      name: z.name,
      count: tables.value.filter((t) => t.zone_id === z.id).length,
    })),
  );
  /** Every selected table in the active zone. */
  const selectedTables = computed(() =>
    zoneTables.value.filter((t) => selectedIds.value.has(t.id)),
  );
  /** The single selected table, or null when 0 or ≥2 are selected. */
  const selected = computed<Table | null>(() =>
    selectedTables.value.length === 1 ? (selectedTables.value[0] ?? null) : null,
  );
  const selectionCount = computed(() => selectedTables.value.length);
  const hasMultiSelection = computed(() => selectedTables.value.length >= 2);
  const printerOptions = computed<PrinterOption[]>(() => [
    AUTO_PRINTER,
    ...printers.items.value.map((p) => ({ id: p.id, name: p.name })),
  ]);
  const tariffOptions = computed<TariffOption[]>(() => [
    INHERIT_TARIFF,
    ...tariffs.items.value.map((t) => ({ id: t.id, name: t.name })),
  ]);
  /** The tariff choices for the *zone* select — "Precio base" instead of the
   *  table's "Hereda de la zona". */
  const zoneTariffOptions = computed<TariffOption[]>(() => [
    BASE_TARIFF,
    ...tariffs.items.value.map((t) => ({ id: t.id, name: t.name })),
  ]);
  /** The catalog as {id, name} — the cubiertos picker's option list. */
  const productOptions = computed(() =>
    products.value.map((p) => ({ id: p.id, name: p.name })),
  );
  /** The active zone's backdrop image (photo/drawing), or null. */
  const backgroundImage = computed(() => activeZone.value?.background_image ?? null);

  function find(id: string): Table | undefined {
    return tables.value.find((t) => t.id === id);
  }
  function zoneById(id: string): Zone | undefined {
    return zones.value.find((z) => z.id === id);
  }
  function codeFor(zoneId: string, codes: string[]): string {
    return nextCode(codes, zonePrefix(zoneId, zoneById(zoneId)?.name ?? ""));
  }

  function persist(t: Table): void {
    dirty.value = true;
    floorRepository
      .updateTable(t.id, {
        zone_id: t.zone_id,
        code: t.code,
        seats: t.seats,
        shape: t.shape,
        x: t.x,
        y: t.y,
        w: t.w,
        h: t.h,
        rotation: t.rotation,
        mergeable: t.mergeable,
        default_printer_id: t.default_printer_id,
        tariff_id: t.tariff_id,
        default_items: t.default_items,
      })
      .match(
        () => {},
        (e) => {
          error.value = e.message;
        },
      );
  }

  // ----- tool / zoom / viewport -----
  function setViewport(w: number, h: number): void {
    viewport.value = { w, h };
  }
  function setTool(t: Tool): void {
    tool.value = t;
  }
  function setZoom(z: number): void {
    zoom.value = clamp(Math.round(z * 100) / 100, ZOOM_MIN, ZOOM_MAX);
  }
  function zoomIn(): void {
    setZoom(zoom.value + 0.1);
  }
  function zoomOut(): void {
    setZoom(zoom.value - 0.1);
  }
  function zoomToFit(viewportW: number, viewportH: number): void {
    const b = bounds.value;
    const pad = 48;
    const fit = Math.min(
      (viewportW - pad) / b.w,
      (viewportH - pad) / b.h,
    );
    setZoom(fit);
  }

  // ----- selection -----
  function isSelected(id: string): boolean {
    return selectedIds.value.has(id);
  }
  function selectOne(id: string): void {
    selectedIds.value = new Set([id]);
  }
  function toggle(id: string): void {
    const next = new Set(selectedIds.value);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    selectedIds.value = next;
  }
  function selectInRect(rect: Rect, additive: boolean): void {
    const hits = zoneTables.value
      .filter((t) => rectsOverlap(rect, { x: t.x, y: t.y, w: t.w, h: t.h }))
      .map((t) => t.id);
    if (additive) {
      const next = new Set(selectedIds.value);
      hits.forEach((id) => next.add(id));
      selectedIds.value = next;
    } else {
      selectedIds.value = new Set(hits);
    }
  }
  function clearSelection(): void {
    selectedIds.value = new Set();
  }

  function selectZone(id: string): void {
    activeZoneId.value = id;
    clearSelection();
  }

  /** Persist a patch to the active zone and merge the result back locally. The
   *  single seam every zone-level edit (backdrop, tariff, cubiertos) writes through. */
  async function persistZone(patch: ZoneUpdate): Promise<void> {
    const id = activeZoneId.value;
    const result = await floorRepository.updateZone(id, patch);
    result.match(
      (updated) => {
        zones.value = zones.value.map((z) => (z.id === id ? { ...z, ...updated } : z));
        dirty.value = true;
      },
      (e) => {
        error.value = e.message;
      },
    );
  }

  /** Set (or clear with null) the active zone's backdrop image; persists it. */
  function setBackground(image: string | null): Promise<void> {
    return persistZone({ background_image: image });
  }

  // ----- zone-level settings (edited when no table is selected) -----
  /** The active zone's price tariff; null = the base price on each product. */
  function setZoneTariff(tariffId: string | null): void {
    void persistZone({ tariff_id: tariffId });
  }
  /** Add a product to the zone's default line (cubiertos), per-guest by default;
   *  a no-op if it is already on the line. */
  function addZoneDefaultItem(productId: string): void {
    const z = activeZone.value;
    if (!z || z.default_items.some((d) => d.product_id === productId)) return;
    void persistZone({
      default_items: [...z.default_items, { product_id: productId, per_guest: true }],
    });
  }
  function setZoneDefaultItemPerGuest(index: number, value: boolean): void {
    const z = activeZone.value;
    if (!z) return;
    void persistZone({
      default_items: z.default_items.map((d, i) =>
        i === index ? { ...d, per_guest: value } : d,
      ),
    });
  }
  function removeZoneDefaultItem(index: number): void {
    const z = activeZone.value;
    if (!z) return;
    void persistZone({ default_items: z.default_items.filter((_, i) => i !== index) });
  }

  // ----- table-level default line (overrides the zone's when non-empty) -----
  function addTableDefaultItem(id: string, productId: string): void {
    const t = find(id);
    if (!t || t.default_items.some((d) => d.product_id === productId)) return;
    t.default_items = [...t.default_items, { product_id: productId, per_guest: true }];
    persist(t);
  }
  function setTableDefaultItemPerGuest(id: string, index: number, value: boolean): void {
    const t = find(id);
    if (!t) return;
    t.default_items = t.default_items.map((d, i) =>
      i === index ? { ...d, per_guest: value } : d,
    );
    persist(t);
  }
  function removeTableDefaultItem(id: string, index: number): void {
    const t = find(id);
    if (!t) return;
    t.default_items = t.default_items.filter((_, i) => i !== index);
    persist(t);
  }

  // ----- move (rigid group) -----
  /** Snapshot of the selection's start positions, taken at gesture start. */
  function selectionSnapshot(): Array<Rect & { id: string }> {
    return selectedTables.value.map((t) => ({
      id: t.id,
      x: t.x,
      y: t.y,
      w: t.w,
      h: t.h,
    }));
  }
  /** Move the whole selection rigidly by `(dx, dy)` from its snapshot. */
  function moveSelectionBy(
    snapshot: Array<Rect & { id: string }>,
    dx: number,
    dy: number,
  ): void {
    const shift = clampGroupShift(snapshot, dx, dy, editBounds.value);
    for (const p of snapshot) {
      const t = find(p.id);
      if (!t) continue;
      t.x = p.x + shift.x;
      t.y = p.y + shift.y;
    }
  }
  /** Persist every selected table (call on move/nudge end). */
  function commitSelection(): void {
    selectedTables.value.forEach(persist);
  }
  /** Keyboard nudge — one grid step in `(dx, dy)` units, persisted. */
  function nudgeSelection(dx: number, dy: number): void {
    const snapshot = selectionSnapshot();
    if (snapshot.length === 0) return;
    moveSelectionBy(snapshot, dx * GRID, dy * GRID);
    commitSelection();
  }

  // ----- single-table geometry (resize/rotate act on one table) -----
  function resizeTo(id: string, w: number, h: number): void {
    const t = find(id);
    if (!t) return;
    const s = clampSize(t.shape, { x: t.x, y: t.y }, w, h, editBounds.value);
    t.w = s.w;
    t.h = s.h;
  }
  function rotateTo(id: string, deg: number): void {
    const t = find(id);
    if (!t) return;
    t.rotation = snapRotation(deg);
  }
  function commit(id: string): void {
    const t = find(id);
    if (t) persist(t);
  }

  // ----- align / distribute (multi) -----
  function applyPlacements(
    placements: Array<{ id: string; x: number; y: number }>,
  ): void {
    for (const p of placements) {
      const t = find(p.id);
      if (!t) continue;
      const pos = clampPosition(p.x, p.y, { w: t.w, h: t.h }, editBounds.value);
      t.x = pos.x;
      t.y = pos.y;
      persist(t);
    }
  }
  function alignSelection(kind: AlignKind): void {
    if (selectedTables.value.length < 2) return;
    applyPlacements(align(selectionSnapshot(), kind));
  }
  function distributeSelection(axis: DistributeAxis): void {
    if (selectedTables.value.length < 3) return;
    applyPlacements(distribute(selectionSnapshot(), axis));
  }

  // ----- single-table inspector edits -----
  function setCode(id: string, code: string): void {
    const t = find(id);
    if (!t) return;
    t.code = code.toUpperCase().slice(0, CODE_MAX);
    persist(t);
  }
  function setSeats(id: string, seats: number): void {
    const t = find(id);
    if (!t || Number.isNaN(seats)) return;
    t.seats = clamp(Math.round(seats), 1, MAX_SEATS);
    persist(t);
  }
  function setShape(id: string, shape: TableShape): void {
    const t = find(id);
    if (!t) return;
    applyShape(t, shape);
    persist(t);
  }
  function setPrinter(id: string, printerId: string | null): void {
    const t = find(id);
    if (!t) return;
    t.default_printer_id = printerId;
    persist(t);
  }
  function setTariff(id: string, tariffId: string | null): void {
    const t = find(id);
    if (!t) return;
    t.tariff_id = tariffId;
    persist(t);
  }
  function toggleMergeable(id: string): void {
    const t = find(id);
    if (!t) return;
    t.mergeable = !t.mergeable;
    persist(t);
  }

  function applyShape(t: Table, shape: TableShape): void {
    t.shape = shape;
    if (shape === "circle") {
      const box = squareBox(t.w, t.h);
      t.w = box.w;
      t.h = box.h;
      t.rotation = 0;
    }
  }

  // ----- bulk inspector edits (multi) — only the fields tables share -----
  function setSeatsAll(seats: number): void {
    if (Number.isNaN(seats)) return;
    selectedTables.value.forEach((t) => setSeats(t.id, seats));
  }
  function setShapeAll(shape: TableShape): void {
    selectedTables.value.forEach((t) => {
      applyShape(t, shape);
      persist(t);
    });
  }
  function setPrinterAll(printerId: string | null): void {
    selectedTables.value.forEach((t) => {
      t.default_printer_id = printerId;
      persist(t);
    });
  }
  function setTariffAll(tariffId: string | null): void {
    selectedTables.value.forEach((t) => {
      t.tariff_id = tariffId;
      persist(t);
    });
  }
  function setMergeableAll(value: boolean): void {
    selectedTables.value.forEach((t) => {
      t.mergeable = value;
      persist(t);
    });
  }

  /** The shared value of a field across the selection, or null if it varies. */
  function common<V>(pick: (t: Table) => V): V | null {
    const list = selectedTables.value;
    const head = list[0];
    if (!head) return null;
    const first = pick(head);
    return list.every((t) => pick(t) === first) ? first : null;
  }
  const commonSeats = computed(() => common((t) => t.seats));
  const commonShape = computed(() => common((t) => t.shape));
  const commonPrinter = computed(() => common((t) => t.default_printer_id));
  const commonTariff = computed(() => common((t) => t.tariff_id));
  const commonMergeable = computed(() => common((t) => t.mergeable));

  // ----- add / duplicate / remove -----
  function makeTableCreate(
    fields: Omit<TableCreate, "state" | "current_order_id">,
  ): TableCreate {
    return { ...fields, state: "free", current_order_id: null };
  }

  async function insert(input: TableCreate, keepSelection = false): Promise<Table | null> {
    const result = await floorRepository.createTable(input);
    return result.match(
      (created) => {
        const copy = { ...created };
        tables.value = [...tables.value, copy];
        if (keepSelection) {
          const next = new Set(selectedIds.value);
          next.add(created.id);
          selectedIds.value = next;
        } else {
          selectedIds.value = new Set([created.id]);
        }
        dirty.value = true;
        return copy;
      },
      (e) => {
        error.value = e.message;
        return null;
      },
    );
  }

  function addTable(shape: TableShape): Promise<Table | null> {
    const size = defaultSize(shape);
    const inZone = zoneTables.value;
    const pos = placeNew(
      size,
      editBounds.value,
      inZone.map((t) => ({ x: t.x, y: t.y })),
    );
    return insert(
      makeTableCreate({
        zone_id: activeZoneId.value,
        code: codeFor(
          activeZoneId.value,
          inZone.map((t) => t.code),
        ),
        seats: shape === "rect" ? 4 : 2,
        shape,
        x: pos.x,
        y: pos.y,
        w: size.w,
        h: size.h,
        rotation: 0,
        mergeable: false,
        default_printer_id: null,
        tariff_id: null,
        default_items: [],
      }),
    );
  }

  function duplicateTable(t: Table, keepSelection: boolean): Promise<Table | null> {
    const inZone = tables.value.filter((x) => x.zone_id === t.zone_id);
    const pos = clampPosition(t.x + GRID, t.y + GRID, { w: t.w, h: t.h }, editBounds.value);
    return insert(
      makeTableCreate({
        zone_id: t.zone_id,
        code: codeFor(
          t.zone_id,
          inZone.map((x) => x.code),
        ),
        seats: t.seats,
        shape: t.shape,
        x: pos.x,
        y: pos.y,
        w: t.w,
        h: t.h,
        rotation: t.rotation,
        mergeable: t.mergeable,
        default_printer_id: t.default_printer_id,
        tariff_id: t.tariff_id,
        default_items: [...t.default_items],
      }),
      keepSelection,
    );
  }

  /** Duplicate every selected table; the copies become the new selection. */
  async function duplicateSelection(): Promise<number> {
    const originals = [...selectedTables.value];
    if (originals.length === 0) return 0;
    clearSelection();
    let n = 0;
    for (const t of originals) {
      const copy = await duplicateTable(t, true);
      if (copy) n += 1;
    }
    return n;
  }

  /** Remove every selected table through the use-case; returns how many went. */
  async function removeSelection(): Promise<number> {
    const targets = [...selectedTables.value];
    if (targets.length === 0) return 0;
    let removed = 0;
    for (const t of targets) {
      const result = await removeTableUseCase.execute(t);
      result.match(
        () => {
          tables.value = tables.value.filter((x) => x.id !== t.id);
          removed += 1;
        },
        (e) => {
          error.value = e.message;
        },
      );
    }
    if (removed > 0) {
      clearSelection();
      dirty.value = true;
    }
    return removed;
  }

  /** Conceptual push to the terminals — clears the dirty flag. */
  function publish(): void {
    dirty.value = false;
  }

  /** Jump to and select the first table whose code starts with `query`. */
  function selectByCode(query: string): void {
    const q = query.trim().toUpperCase();
    if (!q) return;
    const hit = tables.value.find((t) => t.code.toUpperCase().startsWith(q));
    if (!hit) return;
    activeZoneId.value = hit.zone_id;
    selectedIds.value = new Set([hit.id]);
  }

  return {
    // state
    zones,
    activeZoneId,
    activeZone,
    bounds,
    editBounds,
    zoneTabs,
    zoneTables,
    tool,
    zoom,
    selectedIds,
    selectedTables,
    selected,
    selectionCount,
    hasMultiSelection,
    dirty,
    loading,
    error,
    printerOptions,
    tariffOptions,
    zoneTariffOptions,
    productOptions,
    backgroundImage,
    commonSeats,
    commonShape,
    commonPrinter,
    commonTariff,
    commonMergeable,
    // lifecycle
    load,
    selectZone,
    setBackground,
    // zone-level settings
    setZoneTariff,
    addZoneDefaultItem,
    setZoneDefaultItemPerGuest,
    removeZoneDefaultItem,
    // table-level default line
    addTableDefaultItem,
    setTableDefaultItemPerGuest,
    removeTableDefaultItem,
    // tool / zoom / viewport
    setViewport,
    setTool,
    setZoom,
    zoomIn,
    zoomOut,
    zoomToFit,
    // selection
    isSelected,
    selectOne,
    toggle,
    selectInRect,
    clearSelection,
    // move
    selectionSnapshot,
    moveSelectionBy,
    commitSelection,
    nudgeSelection,
    // single geometry
    resizeTo,
    rotateTo,
    commit,
    // align / distribute
    alignSelection,
    distributeSelection,
    // single edits
    setCode,
    setSeats,
    setShape,
    setPrinter,
    setTariff,
    toggleMergeable,
    // bulk edits
    setSeatsAll,
    setShapeAll,
    setPrinterAll,
    setTariffAll,
    setMergeableAll,
    // crud
    addTable,
    duplicateSelection,
    removeSelection,
    publish,
    selectByCode,
  };
}
