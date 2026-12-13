import { errAsync, type ResultAsync } from "neverthrow";
import { ConflictError, type RepoError } from "../../../../shared/errors";
import type { Table } from "../model/floor";
import type { FloorRepository } from "../repositories/floor-repository";

/**
 * Deleting a table is the one floor edit that carries a rule, so — like
 * `SaveProduct` on the product side — it earns a use-case rather than calling the
 * repository straight. A table with live service on it (occupied, or a bill open)
 * must not vanish out from under the frontoffice, so removal is refused with a
 * `ConflictError` (the taxonomy in shared/errors already anticipates exactly this
 * case). The backoffice designer only ever authors `free` geometry, so in
 * practice the guard passes; it exists because these are the same `pos_tables`
 * rows the Sala drives, and the rule belongs with the data, not the screen.
 *
 * Takes the whole `Table` (not just its id) so the state check reads off the row
 * the caller already holds — no extra fetch. Errors are neverthrow `Result`
 * values, never thrown.
 */
export class RemoveTable {
  constructor(private readonly repo: FloorRepository) {}

  execute(table: Table): ResultAsync<boolean, RepoError> {
    if (table.state !== "free" || table.current_order_id != null) {
      return errAsync(
        new ConflictError(
          `No se puede eliminar la mesa ${table.code}: tiene servicio activo.`,
        ),
      );
    }
    return this.repo.removeTable(table.id);
  }
}
