// View collections (ticket 06) — the mock stand-in for PocketBase's server-side
// VIEW compute. A `view` collection is READ-ONLY: its fields and rows aren't
// stored, they're DERIVED from a SQL `SELECT`. Real PocketBase runs that query in
// the database; here we can't (no SQL engine on the mock — map: Not yet specified),
// so we parse the SELECT's column list into fields and fabricate sample rows.
//
// Everything view-specific lives HERE, isolated behind these two functions, so the
// real backend adapter can replace this module wholesale without touching the
// editor (crud/schema/editor) or the deriver's view branch (crud/schema/derive.ts).
// Ported from the approved prototype (src/prototype/schema-editor/model.ts).
import { fieldId, type FieldType, type SchemaField } from "./model";
import type { CrudRow } from "../types";

/** A starter SELECT seeded into a new view, to react to. */
export const STARTER_VIEW_QUERY = `SELECT
  p.id,
  p.name,
  COUNT(l.id) AS total_lineas
FROM products p
LEFT JOIN pos_order_lines l ON l.product_id = p.id
GROUP BY p.id, p.name`;

/** Split a SELECT column list on top-level commas (ignore commas inside parens). */
function splitColumns(list: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let buf = "";
  for (const ch of list) {
    if (ch === "(") depth++;
    else if (ch === ")") depth--;
    if (ch === "," && depth === 0) {
      out.push(buf);
      buf = "";
    } else buf += ch;
  }
  if (buf.trim()) out.push(buf);
  return out;
}

/** A blank derived field — locked (`system`), read-only, not stored. */
function derivedField(key: string, type: FieldType, required: boolean): SchemaField {
  return {
    id: fieldId(),
    key,
    label: key,
    type,
    required,
    inList: true,
    inForm: true,
    defaultValue: null,
    options: [],
    ref: null,
    maxSelect: 1,
    system: true,
  };
}

/**
 * Derive a view's read-only fields from its SELECT — the same idea PocketBase
 * applies (each selected column becomes a field). A naive parse, enough to react
 * to: take each column's alias (`… AS name`) or its trailing identifier, and guess
 * number vs text from aggregate / name hints. `id` is always a required text field.
 *
 * This is the mock's stand-in for PB's server-side compute; the real adapter reads
 * the columns the database actually returns.
 */
export function deriveViewFields(sql: string): SchemaField[] {
  const m = /select\s+([\s\S]*?)\s+from\s/i.exec(sql);
  if (!m) return [];
  return splitColumns(m[1]!).map((raw, i) => {
    const expr = raw.trim();
    const asM = /\s+as\s+["'`]?(\w+)["'`]?$/i.exec(expr);
    const tailM = /(\w+)\s*$/.exec(expr.replace(/["'`]/g, ""));
    const key = (asM?.[1] ?? tailM?.[1] ?? `col${i + 1}`).toLowerCase();
    const lower = expr.toLowerCase();
    const type: FieldType =
      /\b(count|sum|avg|total|min|max)\s*\(|_cents\b|\b(total|importe|cantidad|num|numero)\b/.test(lower)
        ? "number"
        : "text";
    return derivedField(key, type, key === "id");
  });
}

/** A synthetic sample value for a derived field, for the read-only preview rows. */
function sampleValue(f: SchemaField, rowIndex: number): unknown {
  const pick = <T>(arr: readonly T[]): T => arr[rowIndex % arr.length]!;
  switch (f.type) {
    case "number":
      return pick([12, 3, 48, 7, 21]);
    case "money":
      return pick([350, 100, 1200, 890]);
    case "boolean":
      return rowIndex % 2 === 0;
    default:
      return pick([`Ejemplo ${rowIndex + 1}`, "Otro valor", "Tercero", "Cuarto"]);
  }
}

/**
 * Fabricate read-only rows for a view, one synthetic value per derived field —
 * a mock stand-in for the rows PB's query would return. Every row carries an `id`
 * (its list key) even when the SELECT doesn't project one.
 */
export function sampleViewRows(fields: SchemaField[], n = 6): CrudRow[] {
  if (!fields.length) return [];
  return Array.from({ length: n }, (_, i) => {
    const row: CrudRow = { id: `view-${i + 1}` };
    for (const f of fields) row[f.key] = f.key === "id" ? row.id : sampleValue(f, i);
    return row;
  });
}
