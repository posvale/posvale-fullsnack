// The mock purchase-orders store + repository (schema-store pattern). Seeded
// empty — POs are born only when a human's Aplicar commits a proposal line
// (created `pending`; fulfilment deferred). One-line swap to a PocketBase adapter
// at di/container.ts.
import type { ResultAsync } from "neverthrow";
import type { RepoError } from "../../../../shared/errors";
import { CollectionStore } from "../../../../infrastructure/mock/collection-store";
import type {
  PurchaseOrder,
  PurchaseOrderFields,
} from "../../domain/model/purchase-order";
import type { PurchaseOrderRepository } from "../../domain/repositories/purchase-order-repository";

export class MockPurchaseOrderRepository implements PurchaseOrderRepository {
  private readonly store = new CollectionStore<PurchaseOrder>("purchase_orders", []);

  getAll(): ResultAsync<PurchaseOrder[], RepoError> {
    return this.store.list();
  }

  create(input: PurchaseOrderFields): ResultAsync<PurchaseOrder, RepoError> {
    return this.store.create(input);
  }
}
