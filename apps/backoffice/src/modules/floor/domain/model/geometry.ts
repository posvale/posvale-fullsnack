// Floor-plan geometry — the value-objects the designer's layout rules are made
// of (ticket 05). Pure and framework-free (no Vue, no neverthrow): snap-to-grid,
// canvas-bounds clamping, rotation snapping, and the placement/naming rules for a
// new table. The view-model applies these on every drag/resize/rotate so the
// geometry the designer WRITES to `pos_tables` is always grid-aligned and inside
// the room — the same rows the frontoffice Sala reads back.
import type { TableShape } from "./floor";

/** Snap step (px) — half the 40px visual grid drawn on the canvas. */
export const GRID = 20;
/** Minimum table side (px). */
export const MIN = 60;

/** The size of a zone's canvas — the room the tables live in. */
export interface Bounds {
  w: number;
  h: number;
}

// Room dimensions per zone. These are a designer concern, not a `pos_zones`
// column (its fields are name/sort), so they are keyed here by the seed zone ids
// and matched to the frontoffice Sala rooms. A zone with no entry (e.g. one added
// later) falls back to DEFAULT_BOUNDS.
export const DEFAULT_BOUNDS: Bounds = { w: 780, h: 440 };
const ZONE_BOUNDS: Record<string, Bounds> = {
  z_baja: { w: 780, h: 440 },
  z_terraza: { w: 620, h: 360 },
  z_barra: { w: 460, h: 220 },
};

/** The canvas size for a zone, or DEFAULT_BOUNDS when the zone is unknown. */
export function zoneBounds(zoneId: string): Bounds {
  return ZONE_BOUNDS[zoneId] ?? DEFAULT_BOUNDS;
}

// The table-code prefix each seed zone uses (M1…, T1…, B1…). Keyed like
// ZONE_BOUNDS so an emptied seed zone still auto-names faithfully; an unknown
// zone falls back to its name's initial.
const ZONE_PREFIX: Record<string, string> = {
  z_baja: "M",
  z_terraza: "T",
  z_barra: "B",
};

/** The code prefix for a zone — its seed letter, else the zone name's initial. */
export function zonePrefix(zoneId: string, zoneName: string): string {
  return ZONE_PREFIX[zoneId] ?? (zoneName.trim()[0] ?? "M").toUpperCase();
}

/** Round to the nearest grid step. */
export function snap(value: number): number {
  return Math.round(value / GRID) * GRID;
}

/** Constrain a value to `[lo, hi]`. */
export function clamp(value: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, value));
}

/** A table's position on the canvas. */
export interface Position {
  x: number;
  y: number;
}

/** A table's footprint. */
export interface Size {
  w: number;
  h: number;
}

/** Collapse a footprint to a square (its smaller side) — a circle's bbox. */
export function squareBox(w: number, h: number): Size {
  const side = Math.min(w, h);
  return { w: side, h: side };
}

/**
 * Snap + clamp a move so a `w`×`h` table stays fully inside the room. The origin
 * ceiling uses the table size, so a table can never be dragged off any edge.
 */
export function clampPosition(
  x: number,
  y: number,
  size: Size,
  bounds: Bounds,
): Position {
  return {
    x: snap(clamp(x, 0, Math.max(0, bounds.w - size.w))),
    y: snap(clamp(y, 0, Math.max(0, bounds.h - size.h))),
  };
}

/**
 * Snap + clamp a resize at a fixed origin `(x, y)`: never below MIN, never past
 * the far edge. A circle keeps a square bounding box (its rendered radius), so
 * the geometry the Sala reads matches what the designer shows.
 */
export function clampSize(
  shape: TableShape,
  origin: Position,
  w: number,
  h: number,
  bounds: Bounds,
): Size {
  const nw = snap(clamp(w, MIN, Math.max(MIN, bounds.w - origin.x)));
  const nh = snap(clamp(h, MIN, Math.max(MIN, bounds.h - origin.y)));
  return shape === "circle" ? squareBox(nw, nh) : { w: nw, h: nh };
}

/** Snap a rotation to 15° increments, normalised to `[0, 360)`. */
export function snapRotation(deg: number): number {
  const snapped = Math.round(deg / 15) * 15;
  return ((snapped % 360) + 360) % 360;
}

/** The default footprint for a freshly-added table of each shape. */
export function defaultSize(shape: TableShape): Size {
  if (shape === "rect") return { w: 120, h: 80 };
  if (shape === "circle") return { w: 100, h: 100 };
  return { w: 80, h: 80 };
}

/**
 * The next free table code for a zone: reuse the alphabetic prefix the zone's
 * codes already use (e.g. "M7" → "M8"), or `fallbackPrefix` (see `zonePrefix`)
 * for an empty zone, then one past the highest existing number.
 */
export function nextCode(existingCodes: string[], fallbackPrefix: string): string {
  const prefix =
    existingCodes[0]?.match(/^[A-Za-z]+/)?.[0]?.toUpperCase() ??
    fallbackPrefix.toUpperCase();
  const max = existingCodes.reduce((hi, code) => {
    const n = Number.parseInt(code.replace(/\D/g, ""), 10);
    return Number.isNaN(n) ? hi : Math.max(hi, n);
  }, 0);
  return `${prefix}${max + 1}`;
}

/**
 * Where to drop a new table: centred horizontally near the top, nudged down a
 * grid step at a time while it would land exactly on an existing table's origin
 * (so a fresh table is never hidden under another).
 */
export function placeNew(
  size: Size,
  bounds: Bounds,
  occupied: Position[],
): Position {
  const x = snap(clamp(bounds.w / 2 - size.w / 2, 0, Math.max(0, bounds.w - size.w)));
  let y = 40;
  while (
    occupied.some((o) => o.x === x && o.y === y) &&
    y < bounds.h - size.h
  ) {
    y += GRID;
  }
  return { x, y: snap(y) };
}

// ---------- multi-select: alignment, distribution, marquee ----------
// Pure geometry over a group of table rectangles — the "align like Figma"
// operations for the floor designer's multi-selection. Each returns new snapped
// positions keyed by id; the axis a given op doesn't touch is returned unchanged.

/** A positioned box. */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A rect carrying the id of the table it belongs to. */
export interface IdRect extends Rect {
  id: string;
}

/** A new position for one table after an align/distribute op. */
export interface Placement {
  id: string;
  x: number;
  y: number;
}

/** The six edge/centre alignments (relative to the selection's bounding box). */
export type AlignKind =
  | "left"
  | "hcenter"
  | "right"
  | "top"
  | "vcenter"
  | "bottom";

/** The axis to spread a selection along. */
export type DistributeAxis = "h" | "v";

/** The tight bounding box around a group of rects. */
export function boundingBox(rects: Rect[]): Rect {
  const x = Math.min(...rects.map((r) => r.x));
  const y = Math.min(...rects.map((r) => r.y));
  const right = Math.max(...rects.map((r) => r.x + r.w));
  const bottom = Math.max(...rects.map((r) => r.y + r.h));
  return { x, y, w: right - x, h: bottom - y };
}

/** Align a group to one edge/centre of its bounding box (snapped). */
export function align(rects: IdRect[], kind: AlignKind): Placement[] {
  const b = boundingBox(rects);
  return rects.map((r) => {
    let { x, y } = r;
    switch (kind) {
      case "left":
        x = b.x;
        break;
      case "right":
        x = b.x + b.w - r.w;
        break;
      case "hcenter":
        x = b.x + (b.w - r.w) / 2;
        break;
      case "top":
        y = b.y;
        break;
      case "bottom":
        y = b.y + b.h - r.h;
        break;
      case "vcenter":
        y = b.y + (b.h - r.h) / 2;
        break;
    }
    return { id: r.id, x: snap(x), y: snap(y) };
  });
}

/**
 * Spread a group so the gaps between adjacent items are equal, endpoints fixed.
 * Meaningful only for ≥3 items (fewer just returns them unchanged).
 */
export function distribute(rects: IdRect[], axis: DistributeAxis): Placement[] {
  if (rects.length < 3) {
    return rects.map((r) => ({ id: r.id, x: r.x, y: r.y }));
  }
  const horizontal = axis === "h";
  const size = (r: Rect) => (horizontal ? r.w : r.h);
  const pos = (r: Rect) => (horizontal ? r.x : r.y);

  const sorted = [...rects].sort((a, b) => pos(a) - pos(b));
  const first = sorted[0]!;
  const last = sorted[sorted.length - 1]!;
  const start = pos(first);
  const end = pos(last) + size(last);
  const spanned = sorted.reduce((sum, r) => sum + size(r), 0);
  const gap = (end - start - spanned) / (sorted.length - 1);

  const moved = new Map<string, number>();
  let cursor = start;
  for (const r of sorted) {
    moved.set(r.id, snap(cursor));
    cursor += size(r) + gap;
  }
  return rects.map((r) =>
    horizontal
      ? { id: r.id, x: moved.get(r.id) ?? r.x, y: r.y }
      : { id: r.id, x: r.x, y: moved.get(r.id) ?? r.y },
  );
}

/** Do two rects overlap at all? (marquee ∩ table hit-test). */
export function rectsOverlap(a: Rect, b: Rect): boolean {
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  );
}

/**
 * The largest uniform shift `(dx, dy)` a group can take while every member stays
 * inside `bounds` — the group-clamp for moving a multi-selection rigidly. Input
 * `dx`/`dy` are snapped first, then clamped to the tightest per-member limit.
 */
export function clampGroupShift(
  positions: Rect[],
  dx: number,
  dy: number,
  bounds: Bounds,
): Position {
  let loX = -Infinity;
  let hiX = Infinity;
  let loY = -Infinity;
  let hiY = Infinity;
  for (const p of positions) {
    loX = Math.max(loX, -p.x);
    hiX = Math.min(hiX, bounds.w - p.w - p.x);
    loY = Math.max(loY, -p.y);
    hiY = Math.min(hiY, bounds.h - p.h - p.y);
  }
  return {
    x: clamp(snap(dx), loX, hiX),
    y: clamp(snap(dy), loY, hiY),
  };
}
