// The agents-platform action context — the MERGE of every domain context a flow's
// capability nodes can reach (catalog + almacén today). A shipped action authored
// against the narrower `CatalogContext` (or `AlmacenContext`) is safely callable
// with this merged context by function-parameter contravariance, so one
// `Action<AgentContext>[]` can hold both domains' tools and the interpreter runs
// them all through a single ctx object. Framework-free (types only).
import type { CatalogContext } from "../../copilot/domain/catalog-context";
import type { AlmacenContext } from "../../almacen/domain/almacen-context";

/** Everything a capability node's action may read/write across domains. */
export type AgentContext = CatalogContext & AlmacenContext;
