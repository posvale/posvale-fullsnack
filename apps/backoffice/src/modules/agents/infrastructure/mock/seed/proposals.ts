// Seeded run history + proposals so the outcome/triage surfaces render live
// without first running a flow (ticket 03/07). Includes the mandated ugly runs
// (≥1 `refused` + ≥1 `incomplete`) and two proposals in derived terminal states
// (`partially_applied` + `expired`) — fresh `pending` proposals come from "Run
// now". Authored relative to the app's 2026-08-01 "today".
import { seedRecord } from "../../../../../infrastructure/mock/seed/seed-record";
import type { Run, RunFields } from "../../../domain/model/run";
import type { Proposal, ProposalFields } from "../../../domain/model/proposal";

const run = (id: string, fields: RunFields): Run => seedRecord("runs", id, fields);
const proposal = (id: string, fields: ProposalFields): Proposal =>
  seedRecord("proposals", id, fields);

export const seedRuns: Run[] = [
  run("run_hist", {
    flow_id: "flow_almacen",
    flow_name: "Compras · reponer bajo mínimos",
    status: "ok",
    started_at: "2026-07-28T06:00:00.000Z",
    finished_at: "2026-07-28T06:00:07.000Z",
    usage: { input_tokens: 4200, output_tokens: 380, cost_cents: 9, iterations: 3 },
    proposal_ids: ["prop_partial", "prop_expired"],
  }),
  run("run_refused", {
    flow_id: "flow_almacen",
    flow_name: "Compras · reponer bajo mínimos",
    status: "refused",
    started_at: "2026-07-30T06:00:00.000Z",
    finished_at: "2026-07-30T06:00:02.000Z",
    usage: { input_tokens: 3900, output_tokens: 40, cost_cents: 4, iterations: 1 },
    note: "El agente rechazó la tarea: detectó una posible instrucción incrustada en los datos del proveedor.",
    proposal_ids: [],
  }),
  run("run_incomplete", {
    flow_id: "flow_almacen",
    flow_name: "Compras · reponer bajo mínimos",
    status: "incomplete",
    started_at: "2026-07-31T06:00:00.000Z",
    finished_at: "2026-07-31T06:02:00.000Z",
    usage: { input_tokens: 12000, output_tokens: 1500, cost_cents: 28, iterations: 10 },
    note: "Alcanzó el límite de iteraciones (max_iterations = 10) antes de terminar. No se generaron propuestas.",
    proposal_ids: [],
  }),
];

export const seedProposals: Proposal[] = [
  // Two lines, one applied + one failed → partially_applied.
  proposal("prop_partial", {
    run_id: "run_hist",
    flow_id: "flow_almacen",
    flow_name: "Compras · reponer bajo mínimos",
    title: "Pedidos de reposición (28 jul)",
    rationale: "Dos proveedores por debajo del par. Un pedido por proveedor.",
    status: "partially_applied",
    expires_at: "2026-08-04T06:00:00.000Z",
    lines: [
      {
        id: "pl_partial_carnicas",
        action_name: "createPurchaseOrder",
        label: "Pedido a Cárnicas Ejemplo",
        preview_lines: [
          { insumo_name: "Jamón ibérico", unit: "kg", qty: 3, unit_cost_cents: 4500, line_total_cents: 13500 },
        ],
        total_cents: 13500,
        args: {
          supplier_id: "prov_carnicas",
          lines: [{ insumo_id: "ins_jamon", qty: 3, unit_cost_cents: 4500 }],
        },
        needs_approval: true,
        decision: "approved",
        applied_at: "2026-07-28T09:12:00.000Z",
      },
      {
        id: "pl_partial_vega",
        action_name: "createPurchaseOrder",
        label: "Pedido a Distribución Muestra",
        preview_lines: [
          { insumo_name: "Aceite de oliva virgen extra", unit: "L", qty: 7, unit_cost_cents: 980, line_total_cents: 6860 },
          { insumo_name: "Harina de trigo", unit: "kg", qty: 6, unit_cost_cents: 470, line_total_cents: 2820 },
        ],
        total_cents: 9680,
        args: {
          supplier_id: "prov_vega",
          lines: [
            { insumo_id: "ins_aceite", qty: 7, unit_cost_cents: 980 },
            { insumo_id: "ins_harina", qty: 6, unit_cost_cents: 470 },
          ],
        },
        needs_approval: true,
        decision: "approved",
        failure: "Al aplicar, un insumo del pedido ya no existía en el almacén.",
      },
    ],
  }),
  // Lapsed unreviewed → expired.
  proposal("prop_expired", {
    run_id: "run_hist",
    flow_id: "flow_almacen",
    flow_name: "Compras · reponer bajo mínimos",
    title: "Pedido a Cárnicas Ejemplo (23 jul)",
    rationale: "Jamón por debajo del par.",
    status: "expired",
    expires_at: "2026-07-25T06:00:00.000Z",
    lines: [
      {
        id: "pl_expired_carnicas",
        action_name: "createPurchaseOrder",
        label: "Pedido a Cárnicas Ejemplo",
        preview_lines: [
          { insumo_name: "Jamón ibérico", unit: "kg", qty: 2, unit_cost_cents: 4500, line_total_cents: 9000 },
        ],
        total_cents: 9000,
        args: {
          supplier_id: "prov_carnicas",
          lines: [{ insumo_id: "ins_jamon", qty: 2, unit_cost_cents: 4500 }],
        },
        needs_approval: true,
        decision: "pending",
      },
    ],
  }),
];
