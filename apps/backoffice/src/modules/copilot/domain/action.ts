// The hardened, production-shaped Action contract (ticket 04) — the framework-
// free domain object every catalog tool is authored as. It knows nothing about
// Claude, the SDK, Vue, or TanStack; the DRIVER is the only thing that touches
// those. That single seam is what lets the ScriptedDriver (offline double) and
// the ClaudeDriver (real) bind the IDENTICAL `Action[]`.
import { errAsync, type ResultAsync } from "neverthrow";
// zod/v4 (bundled in zod 3.25) — the SDK's `betaZodTool` (ticket 04 §1) is typed
// against `zod/v4`, so the ONE schema that feeds both the model and this
// validation must be v4. The v3→v4 switch is API-compatible for everything used
// here (object/enum/union/literal/optional/nullable/min/max/int/describe/infer).
import { z } from "zod/v4";
import {
  RepoError,
  ValidationError,
  type RepoErrorKind,
} from "../../../shared/errors";
import type {
  Product,
  ProductCourse,
  ProductState,
} from "../../products/domain/model/product";
import type { BulkOp, ResolvedRow } from "./resolve-bulk";
import type { CatalogContext } from "./catalog-context";

// ---- results ---------------------------------------------------------------

/** The structured selector `listProducts` reads (never free text, ticket 03). */
export interface ProductFilter {
  id?: string;
  category_id?: string;
  station_id?: string;
  course?: ProductCourse;
  state?: ProductState;
}

/**
 * The ONE discriminated result every action returns (ticket 04 §3). The driver
 * serializes it to compact JSON as the model's `tool_result`, and the gen-UI
 * registry keys off `kind`. Actions return domain types (`Product`, …) — no
 * Claude/Vue shapes leak in. `bulk-preview` is the pre-commit resolved effect a
 * gated action shows; `bulk-result` is the post-commit confirmation.
 */
export type ActionResult =
  | { kind: "product"; product: Product }
  | { kind: "product-list"; products: Product[]; filter?: ProductFilter }
  | { kind: "bulk-preview"; op: BulkOp; rows: ResolvedRow[] }
  | { kind: "bulk-result"; op: BulkOp; affected: number; rows: ResolvedRow[] }
  // --- domain-neutral results (the Almacén exemplar + any future domain) -------
  // Additive only: the Action *contract* — the AutoAction|GatedAction gate,
  // `defineAction`, and the `ToolError` taxonomy — is unchanged, and NO
  // `domain`/`access`/`mutates` is added to the Action type (the capability
  // registry stays their sole home). These three carry structured records the
  // deterministic interpreter reads into its `{kind, items[]}` envelope so a
  // non-catalog action (insumos, purchase orders) can express its read/gated-write
  // effects without a catalog-shaped `product`/`bulk-*` result. `write-preview`
  // is the generic twin of `bulk-preview` — the resolved, not-yet-committed effect
  // a gated write shows; `write-result` its post-commit confirmation.
  | { kind: "records"; recordKind: string; items: ReadonlyArray<Record<string, unknown>> }
  | {
      kind: "write-preview";
      label: string;
      args: Record<string, unknown>;
      lines: ReadonlyArray<Record<string, unknown>>;
      total_cents: number;
    }
  | { kind: "write-result"; label: string; record: Record<string, unknown> }
  | { kind: "error"; error: ToolError };

/**
 * A domain error, projected for the model (ticket 04 §4). `retryable` splits the
 * existing `RepoErrorKind` taxonomy: `validation`/`not_found` are model-caused
 * (correct the args or re-ground, then retry — usually self-heals);
 * `conflict`/`unknown` cannot be fixed by retrying (stop and tell the user).
 */
export interface ToolError {
  kind: RepoErrorKind;
  message: string;
  retryable: boolean;
}

/** Model-caused errors invite a bounded retry; the rest are terminal. */
export function isRetryable(kind: RepoErrorKind): boolean {
  return kind === "validation" || kind === "not_found";
}

/** Project a neverthrow `RepoError` into the model-facing `ToolError`. */
export function toToolError(error: RepoError): ToolError {
  return {
    kind: error.kind,
    message: error.message,
    retryable: isRetryable(error.kind),
  };
}

// ---- the Action type -------------------------------------------------------

// The action context is a generic parameter defaulting to `CatalogContext`, so
// the shipped catalog tools and the copilot driver keep compiling verbatim (the
// default applies — nothing in that layer changed). A second domain (the Almacén
// exemplar) authors its actions as `Action<AlmacenContext>`; the agents-platform
// interpreter runs a MERGED context, and a handler that accepts the narrower
// `CatalogContext` (or `AlmacenContext`) is safely callable with the merged one
// by function-parameter contravariance. The GATE — `needsApproval` ⟺ a pure
// `preview` — and `defineAction` are unchanged: this is a context abstraction,
// not a contract change.

/** An action handler, typed on its parsed args + its context. Errors as values. */
export type Handler<A, C = CatalogContext> = (
  args: A,
  ctx: C,
) => ResultAsync<ActionResult, RepoError>;

/** The stored, args-erased handler the driver dispatches (args pre-validated). */
type StoredHandler<C = CatalogContext> = (
  args: unknown,
  ctx: C,
) => ResultAsync<ActionResult, RepoError>;

interface ActionCommon {
  readonly name: string;
  readonly description: string;
  readonly schema: z.ZodType;
}

/** Auto-run action: no gate, no preview. */
export interface AutoAction<C = CatalogContext> extends ActionCommon {
  readonly needsApproval: false;
  readonly run: StoredHandler<C>;
}

/**
 * Gated action: `needsApproval:true` ⟺ it has a pure `preview`. The type makes a
 * gated action WITHOUT an effect-preview unrepresentable (ticket 04 §5).
 */
export interface GatedAction<C = CatalogContext> extends ActionCommon {
  readonly needsApproval: true;
  readonly preview: StoredHandler<C>;
  readonly run: StoredHandler<C>;
}

export type Action<C = CatalogContext> = AutoAction<C> | GatedAction<C>;

// ---- defineAction ----------------------------------------------------------

type AutoDef<S extends z.ZodType, C> = {
  name: string;
  description: string;
  schema: S;
  needsApproval: false;
  run: Handler<z.infer<S>, C>;
};

type GatedDef<S extends z.ZodType, C> = {
  name: string;
  description: string;
  schema: S;
  needsApproval: true;
  preview: Handler<z.infer<S>, C>;
  run: Handler<z.infer<S>, C>;
};

/**
 * Parse the model's args against the schema BEFORE the handler runs, so "invalid
 * inputs never reach the handler" holds on every path — the ClaudeDriver's
 * `betaZodTool` parses too, but the ScriptedDriver and unit tests dispatch raw
 * objects, and this keeps them equally safe. A parse failure is a `validation`
 * error (retryable) so the model can correct and retry.
 */
function parseThen<S extends z.ZodType, C>(
  schema: S,
  fn: Handler<z.infer<S>, C>,
): StoredHandler<C> {
  return (args, ctx) => {
    const parsed = schema.safeParse(args);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const where = issue?.path.length ? `${issue.path.join(".")}: ` : "";
      return errAsync(
        new ValidationError(`${where}${issue?.message ?? "Argumentos no válidos."}`),
      );
    }
    return fn(parsed.data, ctx);
  };
}

/**
 * Author an action from a single zod schema (ticket 04 §8). The schema is the
 * one source of truth: the driver hands it to `betaZodTool` to emit the model's
 * JSON Schema AND validate its tool-call args, and `defineAction` infers the
 * handler's arg type from the SAME schema (compile-time twin of that runtime
 * guarantee). Returns the args-erased `Action` the flat registry holds.
 */
export function defineAction<S extends z.ZodType, C = CatalogContext>(
  def: AutoDef<S, C> | GatedDef<S, C>,
): Action<C> {
  if (def.needsApproval) {
    return {
      name: def.name,
      description: def.description,
      schema: def.schema,
      needsApproval: true,
      preview: parseThen(def.schema, def.preview),
      run: parseThen(def.schema, def.run),
    };
  }
  return {
    name: def.name,
    description: def.description,
    schema: def.schema,
    needsApproval: false,
    run: parseThen(def.schema, def.run),
  };
}
