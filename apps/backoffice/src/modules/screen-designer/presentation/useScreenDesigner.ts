// The service-screen designer's ViewModel (MVVM) — ticket 02, the editor over the
// layout-as-data seam (ticket 01).
//   view  ->  this view-model  ->  ScreenLayoutRepository  ->  mock store
// It owns the editor's UI state (selection, device, zoom, tree-collapse, and the
// canvas's own representative chrome: active category / mobile sheet) and routes
// EVERY structural write — toggle a zone, resize it, edit component props, toggle
// a slot, pick actions — through `screenLayoutRepository`. The mock repo mutates
// the reactive `layout` this holds in place, so a write re-renders the canvas with
// no reload; the swap to a real PocketBase backend stays a one-line change at
// di/container.ts. Same discipline as the schema editor riding `schemaState`.
//
// This is deliberately NOT `v-model` over the store: the `.vue`s call these
// controlled mutations and re-read the reactive layout, so the repository is the
// one place a real backend plugs in. Preview / Guardar are stubs — in the mock
// nothing is "saved", edits are live (like the schema editor's decorative Save).
import { computed, ref } from "vue";
import { screenLayoutRepository } from "../../../di/container";
import { resetLayouts } from "../infrastructure/mock/screen-layout-store";
import type {
  ActionSlot,
  ScreenLayout,
  Zone,
  ZoneKey,
  ZonePropsPatch,
} from "../domain/model/layout";
import { ACTION_CATALOG } from "../domain/model/action-catalog";

/** The key of the screen this editor edits — the only one seeded (ticket 02
 *  edits the single sale screen; screen CRUD is a later ticket). */
const SCREEN_KEY = "venta";

/** What the inspector is focused on: a zone, one of its action slots, or nothing.
 *  Slots are addressed by their parent zone + own key (slot keys are unique within
 *  a layout, but pairing with the zone keeps the address unambiguous). */
export type Selection =
  | { kind: "zone"; zoneKey: ZoneKey }
  | { kind: "slot"; zoneKey: ZoneKey; slotKey: string }
  | null;

/** Fixed portion bounds per resizable zone (proto-fixed): the lateral rail takes
 *  2–4 of the 12-grid, the order panel 3–6. The central area is never sized (it
 *  fills the remainder), so it has no bounds. */
export const SPAN_BOUNDS: Partial<Record<ZoneKey, { min: number; max: number }>> = {
  category_rail: { min: 2, max: 4 },
  order_panel: { min: 3, max: 6 },
};

/** Column bounds for an action slot's button grid (proto-fixed). */
export const SLOT_COLS = { min: 1, max: 6 } as const;

/** Human display names for the action slots — the model stores keys, not labels;
 *  the tree and the inspector share this one map. */
export const SLOT_LABELS: Record<string, string> = {
  top_bar_left: "Acciones · izquierda",
  top_bar_right: "Acciones · derecha",
  order_ticket: "Acciones de ticket / línea",
  order_pay: "Acciones de cobro",
  footer: "Rejilla de acciones",
};
export function slotLabel(key: string): string {
  return SLOT_LABELS[key] ?? key;
}

export const ZOOM_MIN = 0.4;

/** The view-model object the host shares with its child views (tree / inspector /
 *  canvas bind to it). Exported so those `.vue`s can type their `vm` prop. */
export type ScreenDesignerVm = ReturnType<typeof useScreenDesigner>;

export function useScreenDesigner() {
  const layout = ref<ScreenLayout | null>(null);
  const selection = ref<Selection>(null);
  const device = ref<"desktop" | "mobile">("desktop");
  const zoom = ref(0.75);
  /** Once the user zooms by hand, stop auto-fitting on resize / device switch. */
  const userZoomed = ref(false);
  /** Zone keys whose action-slot children are collapsed in the tree. */
  const collapsed = ref<Set<ZoneKey>>(new Set());
  /** Canvas chrome only (representative, not persisted): the highlighted category
   *  and whether the mobile order sheet is expanded. */
  const activeCat = ref("entrantes");
  const mobileSheet = ref(false);
  const loading = ref(true);
  const error = ref<string | null>(null);

  // ----- lifecycle -----
  async function load(): Promise<void> {
    loading.value = true;
    error.value = null;
    const result = await screenLayoutRepository.getLayout(SCREEN_KEY);
    result.match(
      (l) => {
        layout.value = l;
      },
      (e) => {
        error.value = e.message;
      },
    );
    loading.value = false;
  }

  // ----- reads -----
  function zone(key: ZoneKey): Zone | undefined {
    return layout.value?.zones.find((z) => z.key === key);
  }
  function slot(zoneKey: ZoneKey, slotKey: string): ActionSlot | undefined {
    return zone(zoneKey)?.slots.find((s) => s.key === slotKey);
  }

  /** The selected zone (its own, or the parent of the selected slot). */
  const selectedZone = computed<Zone | null>(() => {
    if (!selection.value) return null;
    return zone(selection.value.zoneKey) ?? null;
  });
  /** The selected action slot, or null when a zone (or nothing) is selected. */
  const selectedSlot = computed<ActionSlot | null>(() => {
    const s = selection.value;
    if (s?.kind !== "slot") return null;
    return slot(s.zoneKey, s.slotKey) ?? null;
  });

  // ----- selection -----
  function selectZone(zoneKey: ZoneKey): void {
    selection.value = { kind: "zone", zoneKey };
  }
  function selectSlot(zoneKey: ZoneKey, slotKey: string): void {
    selection.value = { kind: "slot", zoneKey, slotKey };
  }
  function clearSelection(): void {
    selection.value = null;
  }
  function isSelectedZone(zoneKey: ZoneKey): boolean {
    return selection.value?.kind === "zone" && selection.value.zoneKey === zoneKey;
  }
  function isSelectedSlot(zoneKey: ZoneKey, slotKey: string): boolean {
    return (
      selection.value?.kind === "slot" &&
      selection.value.zoneKey === zoneKey &&
      selection.value.slotKey === slotKey
    );
  }

  // ----- tree collapse -----
  function isCollapsed(zoneKey: ZoneKey): boolean {
    return collapsed.value.has(zoneKey);
  }
  function toggleCollapse(zoneKey: ZoneKey): void {
    const next = new Set(collapsed.value);
    if (next.has(zoneKey)) next.delete(zoneKey);
    else next.add(zoneKey);
    collapsed.value = next;
  }

  // ----- mutations (every one routes through the repository) -----
  function fail(e: { message: string }): void {
    error.value = e.message;
  }

  function toggleZone(zoneKey: ZoneKey): void {
    const z = zone(zoneKey);
    if (!z) return;
    screenLayoutRepository
      .updateZone(SCREEN_KEY, zoneKey, { enabled: !z.enabled })
      .match(() => {}, fail);
  }
  function setZoneSpan(zoneKey: ZoneKey, span: number): void {
    screenLayoutRepository
      .updateZone(SCREEN_KEY, zoneKey, { span })
      .match(() => {}, fail);
  }
  function setZoneProps(zoneKey: ZoneKey, props: ZonePropsPatch): void {
    screenLayoutRepository
      .updateZone(SCREEN_KEY, zoneKey, { props })
      .match(() => {}, fail);
  }

  function toggleSlot(zoneKey: ZoneKey, slotKey: string): void {
    const s = slot(zoneKey, slotKey);
    if (!s) return;
    screenLayoutRepository
      .updateSlot(SCREEN_KEY, zoneKey, slotKey, { enabled: !s.enabled })
      .match(() => {}, fail);
  }
  function setSlotColumns(zoneKey: ZoneKey, slotKey: string, columns: number): void {
    screenLayoutRepository
      .updateSlot(SCREEN_KEY, zoneKey, slotKey, { columns })
      .match(() => {}, fail);
  }
  /** Toggle one action in a slot. The store re-sorts into catalog order and drops
   *  ids foreign to the purpose, so we just add/remove and hand it the full set. */
  function toggleAction(zoneKey: ZoneKey, slotKey: string, actionId: string): void {
    const s = slot(zoneKey, slotKey);
    if (!s) return;
    const next = s.actions.includes(actionId)
      ? s.actions.filter((a) => a !== actionId)
      : [...s.actions, actionId];
    screenLayoutRepository
      .updateSlot(SCREEN_KEY, zoneKey, slotKey, { actions: next })
      .match(() => {}, fail);
  }

  /** The purpose's full catalog — what the inspector's checklist offers. */
  function catalogFor(slotItem: ActionSlot) {
    return ACTION_CATALOG[slotItem.purpose];
  }

  // ----- device / zoom -----
  function setDevice(d: "desktop" | "mobile"): void {
    device.value = d;
    mobileSheet.value = false;
    userZoomed.value = false;
  }
  function setActiveCat(cat: string): void {
    activeCat.value = cat;
  }
  function toggleMobileSheet(): void {
    mobileSheet.value = !mobileSheet.value;
  }
  function setZoom(z: number): void {
    zoom.value = Math.max(ZOOM_MIN, Math.min(1.1, Math.round(z * 100) / 100));
  }
  function zoomIn(): void {
    userZoomed.value = true;
    setZoom(zoom.value + 0.1);
  }
  function zoomOut(): void {
    userZoomed.value = true;
    setZoom(zoom.value - 0.1);
  }
  /** Fit the device frame to the canvas width, until the user zooms by hand. */
  function fitZoom(availWidth: number): void {
    if (userZoomed.value) return;
    const avail = availWidth - 52; // minus canvas horizontal padding
    const devW = device.value === "mobile" ? 396 : 1180;
    const max = device.value === "mobile" ? 1.0 : 0.9;
    zoom.value = Math.max(ZOOM_MIN, Math.min(max, avail / devW));
  }

  // ----- reset -----
  /** Restore the shipped sale screen (the toolbar ⟲) and reload it. */
  async function reset(): Promise<void> {
    resetLayouts();
    selection.value = null;
    await load();
  }

  return {
    // state
    layout,
    selection,
    selectedZone,
    selectedSlot,
    device,
    zoom,
    activeCat,
    mobileSheet,
    loading,
    error,
    // lifecycle
    load,
    reset,
    // reads
    zone,
    slot,
    catalogFor,
    // selection
    selectZone,
    selectSlot,
    clearSelection,
    isSelectedZone,
    isSelectedSlot,
    // tree
    isCollapsed,
    toggleCollapse,
    // mutations
    toggleZone,
    setZoneSpan,
    setZoneProps,
    toggleSlot,
    setSlotColumns,
    toggleAction,
    // device / zoom
    setDevice,
    setActiveCat,
    toggleMobileSheet,
    zoomIn,
    zoomOut,
    fitZoom,
  };
}
