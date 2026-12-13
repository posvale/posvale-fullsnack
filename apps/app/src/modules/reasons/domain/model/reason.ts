// The polymorphic reason catalog (FrontRest-adoption ticket 02). One collection
// discriminated by `kind` — the POS always queries "reasons for *this* action"
// and the backoffice edits them in one kind-filtered CRUD, rather than parallel
// per-kind collections. Framework-free; discount value is percent or integer
// cents depending on `valueType`.

/** What a reason is picked for. Gating lives on the *action* (ticket 02 §3), not
 * the reason, so there is no "requires supervisor" flag here. */
export type ReasonKind = "discount" | "void" | "waste";

/** Fields every reason carries, whatever its kind. */
interface ReasonBase {
  id: string;
  label: string;
  kind: ReasonKind;
  active: boolean;
  /** Display order in the POS reason picker. */
  sort: number;
}

/**
 * A discount reason (ticket 05 owns the *behaviour*; this is the shape). `value`
 * is a percent when `valueType` is `percent`, else integer cents. `modifiable`
 * lets the operator enter a value *below* the default (the default is the
 * ceiling); when false the default applies as-is.
 */
export interface DiscountReason extends ReasonBase {
  kind: "discount";
  valueType: "percent" | "amount";
  value: number;
  modifiable: boolean;
}

/** A void reason — consumed by a Return (ticket 04). `affectsStock` is recorded
 * intent only; stock is DEFER, so it is captured and wired to nothing. */
export interface VoidReason extends ReasonBase {
  kind: "void";
  affectsStock: boolean;
}

/** A waste/delete reason (COLD, DEFECTUOSO…). No POS trigger yet — the sent
 * boundary + stock that give it meaning are both deferred (ticket 04). */
export interface WasteReason extends ReasonBase {
  kind: "waste";
  affectsStock: boolean;
}

/** A reason of any kind — a discriminated union on `kind` so callers narrow
 * without casts (a discount carries value+modifiable, a void/waste carries
 * affectsStock). */
export type Reason = DiscountReason | VoidReason | WasteReason;
