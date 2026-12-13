import type { CatalogRepository } from "../modules/catalog/domain/repositories/catalog-repository";
import { InMemoryCatalogRepository } from "../modules/catalog/infrastructure/in-memory-catalog-repository";
import { seedCategories, seedProducts } from "../modules/catalog/infrastructure/mock/seed/catalog";
import type { FloorRepository } from "../modules/floor/domain/repositories/floor-repository";
import { InMemoryFloorRepository } from "../modules/floor/infrastructure/in-memory-floor-repository";
import { seedTables, seedZones } from "../modules/floor/infrastructure/mock/seed/floor";
import type { TenderRepository } from "../modules/order/domain/repositories/tender-repository";
import { InMemoryTenderRepository } from "../modules/order/infrastructure/in-memory-tender-repository";
import type { VenueRepository } from "../modules/venue/domain/repositories/venue-repository";
import { InMemoryVenueRepository } from "../modules/venue/infrastructure/in-memory-venue-repository";
import { seedVenue } from "../modules/venue/infrastructure/mock/seed/venue";
import { businessDay } from "../modules/venue/domain/model/venue";
import type { OperatorRepository } from "../modules/operators/domain/repositories/operator-repository";
import { InMemoryOperatorRepository } from "../modules/operators/infrastructure/in-memory-operator-repository";
import { seedOperators } from "../modules/operators/infrastructure/mock/seed/operators";
import type { ReasonRepository } from "../modules/reasons/domain/repositories/reason-repository";
import { InMemoryReasonRepository } from "../modules/reasons/infrastructure/in-memory-reason-repository";
import { seedReasons } from "../modules/reasons/infrastructure/mock/seed/reasons";
import type { AuditRepository } from "../modules/audit/domain/repositories/audit-repository";
import { InMemoryAuditRepository } from "../modules/audit/infrastructure/in-memory-audit-repository";
import type { TerminalRepository } from "../modules/terminal/domain/repositories/terminal-repository";
import { InMemoryTerminalRepository } from "../modules/terminal/infrastructure/in-memory-terminal-repository";
import { seedTerminal } from "../modules/terminal/infrastructure/mock/seed/terminal";
import type { HeldSaleRepository } from "../modules/service/domain/repositories/held-sale-repository";
import { InMemoryHeldSaleRepository } from "../modules/service/infrastructure/in-memory-held-sale-repository";
import { seedHeldSales } from "../modules/service/infrastructure/mock/seed/held-sales";
import type { CashSessionRepository } from "../modules/cash/domain/repositories/cash-session-repository";
import { InMemoryCashSessionRepository } from "../modules/cash/infrastructure/in-memory-cash-session-repository";
import { seedCashSessions } from "../modules/cash/infrastructure/mock/seed/cash-sessions";

/**
 * The frontoffice composition root — the ONE place that binds a domain
 * repository contract to a concrete adapter, mirroring the backoffice
 * `di/container.ts`. Today every binding is the in-memory (mock) adapter under
 * UI-first mode; moving a feature onto the real backend is a one-line change here
 * (e.g. `new PbCatalogRepository(pb)` over `/pos/v1`), and nothing in
 * domain / use-cases / view-models / views moves. That is why UI-first validation
 * and the eventual backend wiring are the same seam.
 *
 * The running order itself is deliberately NOT bound here: it is per-table state
 * the `useServiceSession` view-model owns for the length of a service (loaded from
 * the floor plan, mutated by `useSell`) until it is tendered. Tender, however,
 * DOES cross the seam — settling a sale allocates a local operation number, so the
 * `tenderRepository` (mock counter today, `POST /pos/v1/tender` later) is bound
 * here alongside the catalog and the floor plan.
 */
export const catalogRepository: CatalogRepository = new InMemoryCatalogRepository(
  seedCategories,
  seedProducts,
);

export const floorRepository: FloorRepository = new InMemoryFloorRepository(
  seedZones,
  seedTables,
);

export const tenderRepository: TenderRepository = new InMemoryTenderRepository();

/**
 * Per-venue settings (FrontRest-adoption 01/02/08): the breaking hour that owns
 * the business day, plus the till toggles the backoffice configures. Read by the
 * POS to derive/display the current business day and gate cash/operator flows.
 */
const venueRepositoryImpl = new InMemoryVenueRepository(seedVenue);
export const venueRepository: VenueRepository = venueRepositoryImpl;

/**
 * The operator/reasons/audit spine (FrontRest-adoption ticket 02) — the who + why
 * + trail under every risky selling act. Operators and reasons are read at the
 * till (backoffice owns writes); the audit log is append-only, stamping each
 * event's business day (ticket 01) from the venue's current breaking hour.
 */
export const operatorRepository: OperatorRepository =
  new InMemoryOperatorRepository(seedOperators);

export const reasonRepository: ReasonRepository = new InMemoryReasonRepository(
  seedReasons,
);

export const auditRepository: AuditRepository = new InMemoryAuditRepository(
  (atIso) => businessDay(atIso, venueRepositoryImpl.peekBreakingMinutes()),
);

/**
 * Non-table selling (FrontRest-adoption ticket 07). The terminal config picks the
 * home + selling doors; held sales are the venue-wide "Ventas abiertas" list that
 * unifies open tabs and parked sales under one OpenSale primitive.
 */
export const terminalRepository: TerminalRepository =
  new InMemoryTerminalRepository(seedTerminal);

export const heldSaleRepository: HeldSaleRepository =
  new InMemoryHeldSaleRepository(seedHeldSales);

/**
 * Cash & close (FrontRest-adoption ticket 08). The per-terminal drawer session
 * the Z operates on; cash movements + the Z cut emit onto the audit spine
 * (`auditRepository`), and expected cash is derived cash-only from the float,
 * cash receipts and those movements.
 */
export const cashSessionRepository: CashSessionRepository =
  new InMemoryCashSessionRepository(seedCashSessions);
