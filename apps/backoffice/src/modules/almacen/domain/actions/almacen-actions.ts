// The exemplar Almacén tools (ticket 06), authored via `defineAction` over the
// shipped contract — 2 reads (auto) + 1 gated write. `createPurchaseOrder` is a
// PLAIN gated write (its `preview` resolves + costs the PO, its `run` persists it
// `pending`); "proposing" is the generic agents-platform machinery, not something
// this action knows about. Aplicar creates the PO and does NOT touch stock
// (ordered ≠ received). Framework-free: no SDK, no Vue, no container — the actions
// reach the world only through `AlmacenContext`. Money is integer cents.
import { errAsync, okAsync, ResultAsync } from "neverthrow";
import { z } from "zod/v4";
import {
  NotFoundError,
  ValidationError,
  type RepoError,
} from "../../../../shared/errors";
import {
  defineAction,
  type Action,
  type ActionResult,
} from "../../../copilot/domain/action";
import { isLow, orderQty } from "../model/insumo";
import type { Proveedor } from "../model/proveedor";
import type { AlmacenContext } from "../almacen-context";

/** A convenient typed shorthand for the Almacén-scoped Action. */
type AlmacenAction = Action<AlmacenContext>;

// ---- shared PO resolution --------------------------------------------------

/** One resolved, costed PO line — the display projection + the persisted line. */
interface ResolvedLine {
  insumo_id: string;
  insumo_name: string;
  unit: string;
  qty: number;
  unit_cost_cents: number;
  line_total_cents: number;
}
interface ResolvedPO {
  supplier: Proveedor;
  lines: ResolvedLine[];
  total_cents: number;
}

const poLineSchema = z.object({
  insumo_id: z.string(),
  qty: z.number().positive().describe("Cantidad a pedir (unidades del insumo)"),
  unit_cost_cents: z
    .number()
    .int()
    .min(0)
    .optional()
    .describe("Coste unitario en CÉNTIMOS; si se omite se toma el último coste del insumo"),
});

const createPoSchema = z.object({
  supplier_id: z.string().describe("Id del proveedor (todas las líneas deben ser suyas)"),
  lines: z.array(poLineSchema).min(1).describe("Líneas del pedido"),
});

const noArgsSchema = z.object({});
const listInsumosSchema = z.object({
  supplier_id: z.string().optional(),
  low: z.boolean().optional(),
});

/**
 * Resolve + validate a PO over the CURRENT insumos/proveedores, so `preview` and
 * `run` agree by construction (mirrors `resolveBulk`). Validates the supplier
 * exists, every insumo exists AND belongs to that supplier (one supplier per
 * insumo), and fills each line's unit cost from `last_cost_cents` when omitted.
 */
function resolvePO(
  args: z.infer<typeof createPoSchema>,
  ctx: AlmacenContext,
): ResultAsync<ResolvedPO, RepoError> {
  return ResultAsync.combine([ctx.listInsumos(), ctx.listProveedores()]).andThen(
    ([insumos, proveedores]) => {
      const supplier = proveedores.find((p) => p.id === args.supplier_id);
      if (!supplier) return errAsync(new NotFoundError("proveedores", args.supplier_id));
      const byId = new Map(insumos.map((i) => [i.id, i]));
      const lines: ResolvedLine[] = [];
      for (const line of args.lines) {
        const insumo = byId.get(line.insumo_id);
        if (!insumo) return errAsync(new NotFoundError("insumos", line.insumo_id));
        if (insumo.supplier_id !== args.supplier_id) {
          return errAsync(
            new ValidationError(
              `«${insumo.name}» no pertenece a «${supplier.name}».`,
            ),
          );
        }
        const unit_cost_cents = line.unit_cost_cents ?? insumo.last_cost_cents;
        lines.push({
          insumo_id: insumo.id,
          insumo_name: insumo.name,
          unit: insumo.unit,
          qty: line.qty,
          unit_cost_cents,
          line_total_cents: line.qty * unit_cost_cents,
        });
      }
      const total_cents = lines.reduce((s, l) => s + l.line_total_cents, 0);
      return okAsync({ supplier, lines, total_cents });
    },
  );
}

// ---- the 3 tools -----------------------------------------------------------

/** 1 — listLowStock (read, auto). The reorder set: insumos below par, each with
 *  its deficit, order-up-to quantity, and resolved supplier. Grounds the flow. */
const listLowStock: AlmacenAction = defineAction<typeof noArgsSchema, AlmacenContext>({
  name: "listLowStock",
  description:
    "Lista los insumos bajo mínimos (stock por debajo del par), cada uno con su déficit, la cantidad a pedir para volver al par y su proveedor. Úsalo para decidir qué comprar.",
  schema: noArgsSchema,
  needsApproval: false,
  run: (_args, ctx) =>
    ResultAsync.combine([ctx.listInsumos(), ctx.listProveedores()]).map(
      ([insumos, proveedores]): ActionResult => {
        const supplierName = new Map(proveedores.map((p) => [p.id, p.name]));
        const items = insumos.filter(isLow).map((i) => ({
          insumo_id: i.id,
          name: i.name,
          unit: i.unit,
          stock_level: i.stock_level,
          par_level: i.par_level,
          deficit: i.par_level - i.stock_level,
          order_qty: orderQty(i),
          supplier_id: i.supplier_id,
          supplier_name: supplierName.get(i.supplier_id) ?? "—",
          last_cost_cents: i.last_cost_cents,
        }));
        return { kind: "records", recordKind: "low-stock", items };
      },
    ),
});

/** 2 — listInsumos (read, auto). The full stock list, optionally filtered by
 *  supplier and/or the low flag. Structured filter, never free text. */
const listInsumos: AlmacenAction = defineAction<typeof listInsumosSchema, AlmacenContext>({
  name: "listInsumos",
  description:
    "Lista los insumos del almacén. Filtros opcionales: `supplier_id` (un proveedor) y `low` (solo bajo mínimos). Los campos se combinan con AND.",
  schema: listInsumosSchema,
  needsApproval: false,
  run: (args, ctx) =>
    ctx.listInsumos().map((insumos): ActionResult => {
      const items = insumos
        .filter((i) => (args.supplier_id ? i.supplier_id === args.supplier_id : true))
        .filter((i) => (args.low ? isLow(i) : true))
        .map((i) => ({
          insumo_id: i.id,
          name: i.name,
          unit: i.unit,
          stock_level: i.stock_level,
          par_level: i.par_level,
          supplier_id: i.supplier_id,
          last_cost_cents: i.last_cost_cents,
        }));
      return { kind: "records", recordKind: "insumo", items };
    }),
});

/** 3 — createPurchaseOrder (write, 🔒 gate). A plain gated write: `preview`
 *  resolves + costs the lines and totals them; `run` persists the PO `pending`.
 *  Under an unattended run only `preview` is ever reached (the structural gate). */
const createPurchaseOrder: AlmacenAction = defineAction<
  typeof createPoSchema,
  AlmacenContext
>({
  name: "createPurchaseOrder",
  description:
    "Crea un pedido de compra a un proveedor con líneas {insumo_id, qty, unit_cost_cents?}. El coste en CÉNTIMOS; si se omite se toma el último coste del insumo. Operación con dinero → requiere confirmación; el preview muestra las líneas costeadas y el total.",
  schema: createPoSchema,
  needsApproval: true,
  preview: (args, ctx) =>
    resolvePO(args, ctx).map((po): ActionResult => ({
      kind: "write-preview",
      label: `Pedido a ${po.supplier.name}`,
      // The resolved args `run` will replay — unit costs baked in, so the
      // proposal line never re-reads the flow (ticket 03).
      args: {
        supplier_id: args.supplier_id,
        lines: po.lines.map((l) => ({
          insumo_id: l.insumo_id,
          qty: l.qty,
          unit_cost_cents: l.unit_cost_cents,
        })),
      },
      lines: po.lines.map((l) => ({ ...l })),
      total_cents: po.total_cents,
    })),
  run: (args, ctx) =>
    resolvePO(args, ctx)
      .andThen((po) =>
        ctx.createPurchaseOrder({
          supplier_id: po.supplier.id,
          status: "pending",
          lines: po.lines.map((l) => ({
            insumo_id: l.insumo_id,
            qty: l.qty,
            unit_cost_cents: l.unit_cost_cents,
          })),
          total_cents: po.total_cents,
          created_at: new Date().toISOString(),
        }),
      )
      .map((order): ActionResult => ({
        kind: "write-result",
        label: `Pedido a ${order.supplier_id}`,
        record: order as unknown as Record<string, unknown>,
      })),
});

/** The flat Almacén registry — read first, then the gated write. */
export const almacenActions: AlmacenAction[] = [
  listLowStock,
  listInsumos,
  createPurchaseOrder,
];
