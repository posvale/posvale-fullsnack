// The mock screen-layout store (ticket 01) — the in-memory, reactive source of
// truth for the layout-as-data model, and the `MockScreenLayoutRepository` that
// writes it. The par of infrastructure/mock/schema-store.ts: where that holds
// the schema, this holds service-screen LAYOUTS. The editor (ticket 02) holds
// the live reactive layout object this returns and reads it in its templates, so
// a write here re-renders the canvas with no reload — exactly how the schema
// editor rides `schemaState`.
//
// Seeded once at module load with the sale screen, transcribed 1:1 from the
// validated proto (domain/model/layout.ts `seedSellLayout`). Swapping to a real
// backend replaces `MockScreenLayoutRepository` with a `PbScreenLayoutRepository`
// (one record per screen in a `screen_layouts` collection) at di/container.ts —
// nothing else moves. Building that PB adapter is out of scope (map: Out of scope).
import { reactive } from "vue";
import { ResultAsync, okAsync, errAsync } from "neverthrow";
import type { RepoError } from "../../../../shared/errors";
import { NotFoundError } from "../../../../shared/errors";
import type {
  ActionSlot,
  ScreenLayout,
  Zone,
} from "../../domain/model/layout";
import { seedSellLayout } from "../../domain/model/layout";
import { orderedActions } from "../../domain/model/action-catalog";
import type {
  ScreenLayoutPatch,
  ScreenLayoutRepository,
  SlotPatch,
  ZonePatch,
} from "../../domain/repositories/screen-layout-repository";

/** The shipped screens. Only the sale screen for now — screen CRUD (a list of
 *  screens, create/rename/duplicate) is a later ticket; here we seed venta. */
function seedLayouts(): ScreenLayout[] {
  return [seedSellLayout()];
}

/**
 * The live layouts. The editor holds the reactive `ScreenLayout` this store
 * returns and reads it directly, so mutating a zone/slot re-renders the canvas.
 * Written only through `MockScreenLayoutRepository`.
 */
export const layoutState = reactive<{ layouts: ScreenLayout[] }>({
  layouts: seedLayouts(),
});

/** Reset to the shipped screens (used by tests / a future editor ⟲). */
export function resetLayouts(): void {
  layoutState.layouts = seedLayouts();
}

// ---- the mock repository ----------------------------------------------------

function findLayout(key: string): ScreenLayout | undefined {
  return layoutState.layouts.find((l) => l.key === key);
}
function findZone(layout: ScreenLayout, zoneKey: string): Zone | undefined {
  return layout.zones.find((z) => z.key === zoneKey);
}

export class MockScreenLayoutRepository implements ScreenLayoutRepository {
  listLayouts(): ResultAsync<ScreenLayout[], RepoError> {
    return okAsync([...layoutState.layouts]);
  }

  getLayout(key: string): ResultAsync<ScreenLayout, RepoError> {
    const layout = findLayout(key);
    return layout ? okAsync(layout) : errAsync(new NotFoundError("screen_layouts", key));
  }

  updateLayout(key: string, patch: ScreenLayoutPatch): ResultAsync<ScreenLayout, RepoError> {
    const layout = findLayout(key);
    if (!layout) return errAsync(new NotFoundError("screen_layouts", key));
    if (patch.name != null) layout.name = patch.name;
    return okAsync(layout);
  }

  updateZone(
    layoutKey: string,
    zoneKey: string,
    patch: ZonePatch,
  ): ResultAsync<Zone, RepoError> {
    const layout = findLayout(layoutKey);
    if (!layout) return errAsync(new NotFoundError("screen_layouts", layoutKey));
    const zone = findZone(layout, zoneKey);
    if (!zone) return errAsync(new NotFoundError(`${layoutKey}.zones`, zoneKey));
    if (patch.enabled !== undefined) zone.enabled = patch.enabled;
    if (patch.span !== undefined) zone.span = patch.span;
    if (patch.props) Object.assign(zone.props, patch.props);
    // Replace the zones array so identity-based computeds re-run.
    layout.zones = [...layout.zones];
    return okAsync(zone);
  }

  updateSlot(
    layoutKey: string,
    zoneKey: string,
    slotKey: string,
    patch: SlotPatch,
  ): ResultAsync<ActionSlot, RepoError> {
    const layout = findLayout(layoutKey);
    if (!layout) return errAsync(new NotFoundError("screen_layouts", layoutKey));
    const zone = findZone(layout, zoneKey);
    if (!zone) return errAsync(new NotFoundError(`${layoutKey}.zones`, zoneKey));
    const slot = zone.slots.find((s) => s.key === slotKey);
    if (!slot) return errAsync(new NotFoundError(`${zoneKey}.slots`, slotKey));
    if (patch.enabled !== undefined) slot.enabled = patch.enabled;
    if (patch.columns !== undefined) slot.columns = patch.columns;
    // Actions are re-sorted into catalog order and filtered to the purpose, so a
    // toggle keeps the slot's buttons stable and valid.
    if (patch.actions !== undefined) {
      slot.actions = orderedActions(slot.purpose, patch.actions);
    }
    zone.slots = [...zone.slots];
    return okAsync(slot);
  }
}
