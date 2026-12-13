import type { ResultAsync } from "neverthrow";
import type { RepoError } from "../../../../shared/errors";
import type { PurchaseOrder, PurchaseOrderFields } from "../model/purchase-order";

/**
 * The purchase-orders repository CONTRACT. `createPurchaseOrder`'s `run` persists
 * one PO here (born `pending`); the inbox / history can list them. Swapping the
 * mock for a PocketBase adapter is a one-line change at di/container.ts.
 */
export interface PurchaseOrderRepository {
  getAll(): ResultAsync<PurchaseOrder[], RepoError>;
  create(input: PurchaseOrderFields): ResultAsync<PurchaseOrder, RepoError>;
}
