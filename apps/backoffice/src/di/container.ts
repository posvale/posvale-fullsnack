import { InMemoryProductRepository } from "../modules/products/infrastructure/in-memory-product-repository";
import type { ProductRepository } from "../modules/products/domain/repositories/product-repository";
import { SaveProduct } from "../modules/products/domain/use-cases/save-product";
import { seedProducts } from "../infrastructure/mock/seed/products";
import { InMemoryFloorRepository } from "../modules/floor/infrastructure/in-memory-floor-repository";
import type { FloorRepository } from "../modules/floor/domain/repositories/floor-repository";
import { RemoveTable } from "../modules/floor/domain/use-cases/remove-table";
import { seedZones, seedTables } from "../infrastructure/mock/seed/floor";
import type { SchemaRepository } from "../crud/schema/schema-repository";
import { MockSchemaRepository } from "../infrastructure/mock/schema-store";
import type { ScreenLayoutRepository } from "../modules/screen-designer/domain/repositories/screen-layout-repository";
import { MockScreenLayoutRepository } from "../modules/screen-designer/infrastructure/mock/screen-layout-store";
import type { InsumoRepository } from "../modules/almacen/domain/repositories/insumo-repository";
import { MockInsumoRepository } from "../modules/almacen/infrastructure/mock/insumo-store";
import type { ProveedorRepository } from "../modules/almacen/domain/repositories/proveedor-repository";
import { MockProveedorRepository } from "../modules/almacen/infrastructure/mock/proveedor-store";
import type { PurchaseOrderRepository } from "../modules/almacen/domain/repositories/purchase-order-repository";
import { MockPurchaseOrderRepository } from "../modules/almacen/infrastructure/mock/purchase-order-store";
import type { FlowRepository } from "../modules/agents/domain/repositories/flow-repository";
import { MockFlowRepository } from "../modules/agents/infrastructure/mock/flow-store";
import type { ProposalRepository } from "../modules/agents/domain/repositories/proposal-repository";
import { MockProposalRepository } from "../modules/agents/infrastructure/mock/proposal-store";
import type { AgentAuditRepository } from "../modules/agents/domain/repositories/audit-repository";
import { MockAgentAuditRepository } from "../modules/agents/infrastructure/mock/audit-store";

/**
 * The app composition root — the ONE place that binds a domain repository
 * contract to a concrete adapter. Today every binding is the in-memory (mock)
 * adapter; moving a feature onto the real backend is a one-line change here
 * (e.g. `new PbProductRepository(pb)`), and nothing in domain / use-cases /
 * view-models / views moves. This is why UI-first validation and the eventual
 * backend wiring are the same seam.
 *
 * The flat generated-CRUD composables (categorías, estaciones, …) are not listed
 * here: they self-wire to the shared mockClient, exactly as a generated module
 * binds straight to lib/pb.ts. Only the bespoke, rule-bearing features
 * (products, floor) are composed through the container.
 */
export const productRepository: ProductRepository = new InMemoryProductRepository(seedProducts);

// Bespoke use-cases are composed here too — bound to the repository above, so the
// view-model receives a ready-to-call rule object and never touches the adapter.
export const saveProduct = new SaveProduct(productRepository);

export const floorRepository: FloorRepository = new InMemoryFloorRepository(seedZones, seedTables);

// The floor designer's one rule-bearing write — refusing to delete a table with
// live service — bound to the repository above (ticket 05).
export const removeTable = new RemoveTable(floorRepository);

// The schema-as-data seam (posvale-schema-builder ticket 01): the mock schema
// repository the editor writes through. Swapping to a live PocketBase schema
// backend (`new PbSchemaRepository(pb)` over /api/collections) is a one-line
// change here — everything that renders reads the reactive `schemaState` the mock
// mutates. The generic descriptor screens already derive from it via
// crud/schema/derive.ts.
export const schemaRepository: SchemaRepository = new MockSchemaRepository();

// The layout-as-data seam (posvale-sellscreen-designer ticket 01): the mock
// screen-layout repository the service-screen designer writes through. Swapping
// to a live PocketBase backend (`new PbScreenLayoutRepository(pb)`, one record
// per screen in `screen_layouts`) is a one-line change here — the editor holds
// the reactive layout the mock mutates and re-renders on every write. The
// frontoffice runtime will read this same artifact later (another effort).
export const screenLayoutRepository: ScreenLayoutRepository =
  new MockScreenLayoutRepository();

// The exemplar Almacén domain (posvale-agents-platform ticket 06): the stock /
// supplier / purchase-order seam the agents platform's exemplar flow reads and
// writes through. Read-only insumos/proveedores (static seed) + a create-only
// purchase-orders store. One-line swaps to PocketBase adapters later.
export const insumoRepository: InsumoRepository = new MockInsumoRepository();
export const proveedorRepository: ProveedorRepository = new MockProveedorRepository();
export const purchaseOrderRepository: PurchaseOrderRepository =
  new MockPurchaseOrderRepository();

// The flow-as-data seam (posvale-agents-platform ticket 04): the ONE `flows`
// collection the visual builder authors and the interpreter runs. Coarse
// whole-graph `saveFlow`; the node union is parsed at the repo boundary. One-line
// swap to a PocketBase adapter later.
export const flowRepository: FlowRepository = new MockFlowRepository();

// The proposal/run seam (ticket 03): runs = the agent's self-audit + history;
// proposals = the decide-then-apply inbox. Seeded with the ugly runs + terminal
// proposals so the surfaces validate live.
export const proposalRepository: ProposalRepository = new MockProposalRepository();

// The human-decision audit seam (ticket 03 — audit split by actor). Proposal
// decisions record here (the backoffice stand-in for the audit_events spine).
export const agentAuditRepository: AgentAuditRepository = new MockAgentAuditRepository();
