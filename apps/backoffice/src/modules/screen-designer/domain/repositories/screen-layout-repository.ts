// The screen-layout repository CONTRACT (ticket 01) — the write/read seam for the
// layout-as-data model, every fallible op a neverthrow `ResultAsync` (the
// standing backoffice convention; no throw). Deliberately PB-shaped: PocketBase
// would keep one `screen_layouts` record per screen with the layout as
// structured JSON, so the mock impl (infrastructure/mock/screen-layout-store.ts)
// swaps for a real `PbScreenLayoutRepository` in one line at di/container.ts.
//
// Reads for RENDERING don't strictly need to route here — the editor holds the
// live reactive layout the mock mutates in place (same discipline as the schema
// editor over `schemaState`) — but `getLayout`/`listLayouts` are the async read
// surface the view-model loads through. All WRITES go through this contract so
// the seam is the one place a real backend plugs in.
import type { ResultAsync } from "neverthrow";
import type { RepoError } from "../../../../shared/errors";
import type {
  ActionSlot,
  ScreenLayout,
  Zone,
  ZonePropsPatch,
} from "../model/layout";

/** The editable slice of a screen's own identity/metadata. */
export interface ScreenLayoutPatch {
  name?: string;
}

/** The editable slice of a zone: visibility, its grid span, and its component
 *  props (merged shallowly). The component itself is fixed and not patchable. */
export interface ZonePatch {
  enabled?: boolean;
  /** Portions of the 12-grid; `null` for auto/full-width zones. */
  span?: number | null;
  props?: ZonePropsPatch;
}

/** The editable slice of an action slot: visibility, its column count, and the
 *  chosen action ids (kept in catalog order by the store). */
export interface SlotPatch {
  enabled?: boolean;
  columns?: number;
  actions?: string[];
}

export interface ScreenLayoutRepository {
  /** Every screen layout, in registry order. */
  listLayouts(): ResultAsync<ScreenLayout[], RepoError>;
  /** One layout by key, or `NotFoundError`. */
  getLayout(key: string): ResultAsync<ScreenLayout, RepoError>;
  /** Patch a layout's metadata (name). */
  updateLayout(key: string, patch: ScreenLayoutPatch): ResultAsync<ScreenLayout, RepoError>;
  /** Patch a zone's visibility / span / component props. */
  updateZone(layoutKey: string, zoneKey: string, patch: ZonePatch): ResultAsync<Zone, RepoError>;
  /** Patch an action slot's visibility / columns / chosen actions. */
  updateSlot(
    layoutKey: string,
    zoneKey: string,
    slotKey: string,
    patch: SlotPatch,
  ): ResultAsync<ActionSlot, RepoError>;
}
