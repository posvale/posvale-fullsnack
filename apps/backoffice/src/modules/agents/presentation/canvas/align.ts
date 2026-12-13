// Pure align/distribute for the canvas — Figma-style, relative to the selection's
// bounding box. Given the selected nodes' boxes ({id,x,y,w,h}) and an op, returns
// only the nodes whose position changes → the caller applies them. Framework-free
// and deterministic. Distribute spaces node CENTRES evenly between the two extremes
// (endpoints stay put) and needs ≥3 nodes; the six aligns need ≥2.
export type AlignOp =
  | "left"
  | "hcenter"
  | "right"
  | "top"
  | "vcenter"
  | "bottom"
  | "dist-h"
  | "dist-v";

export interface NodeBox {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export type Positions = Record<string, { x: number; y: number }>;

export function alignBoxes(boxes: NodeBox[], op: AlignOp): Positions {
  const out: Positions = {};
  if (boxes.length < 2) return out;

  if (op === "dist-h" || op === "dist-v") return distribute(boxes, op === "dist-h");

  const minX = Math.min(...boxes.map((b) => b.x));
  const maxX = Math.max(...boxes.map((b) => b.x + b.w));
  const minY = Math.min(...boxes.map((b) => b.y));
  const maxY = Math.max(...boxes.map((b) => b.y + b.h));
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;

  for (const b of boxes) {
    let { x, y } = b;
    if (op === "left") x = minX;
    else if (op === "right") x = maxX - b.w;
    else if (op === "hcenter") x = cx - b.w / 2;
    else if (op === "top") y = minY;
    else if (op === "bottom") y = maxY - b.h;
    else if (op === "vcenter") y = cy - b.h / 2;
    if (x !== b.x || y !== b.y) out[b.id] = { x: Math.round(x), y: Math.round(y) };
  }
  return out;
}

/** Even centre spacing between the two extreme nodes (endpoints unchanged). */
function distribute(boxes: NodeBox[], horizontal: boolean): Positions {
  const out: Positions = {};
  if (boxes.length < 3) return out;
  const centre = (b: NodeBox) => (horizontal ? b.x + b.w / 2 : b.y + b.h / 2);
  const sorted = [...boxes].sort((a, b) => centre(a) - centre(b));
  const first = centre(sorted[0]!);
  const step = (centre(sorted[sorted.length - 1]!) - first) / (sorted.length - 1);
  sorted.forEach((b, i) => {
    const c = first + step * i;
    const next = horizontal
      ? { x: Math.round(c - b.w / 2), y: Math.round(b.y) }
      : { x: Math.round(b.x), y: Math.round(c - b.h / 2) };
    if (next.x !== b.x || next.y !== b.y) out[b.id] = next;
  });
  return out;
}
