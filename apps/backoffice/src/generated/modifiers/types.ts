// MOCK STAND-IN — generated-shape types for the flat modifiers CRUD module (the
// `auto` Modificadores screen). Three related collections: a `modifier_groups`
// header, its `modifiers` options, and the `product_modifier_groups` join that
// attaches a group to a product (managed from the product sheet, ticket 04). See
// generated/categories/types.ts for why this is hand-written for now.

/** The `modifier_groups` header — how many options a diner must/can pick. */
export interface ModifierGroupFields {
  name: string;
  min_select: number;
  max_select: number;
  required: boolean;
}

export interface ModifierGroup extends ModifierGroupFields {
  id: string;
  created: string;
  updated: string;
  collectionId: string;
  collectionName: "modifier_groups";
}

export type ModifierGroupCreate = ModifierGroupFields;
export type ModifierGroupUpdate = Partial<ModifierGroupFields>;

/**
 * The `modifiers` option inside a group. Price delta is either an absolute cent
 * amount (`price_delta_cents`, e.g. "Extra jamón +2,00 €") or a percentage
 * (`price_delta_pct`, e.g. "Media ración −40%").
 */
export interface ModifierFields {
  group_id: string;
  name: string;
  price_delta_cents: number;
  price_delta_pct: number | null;
}

export interface Modifier extends ModifierFields {
  id: string;
  created: string;
  updated: string;
  collectionId: string;
  collectionName: "modifiers";
}

export type ModifierCreate = ModifierFields;
export type ModifierUpdate = Partial<ModifierFields>;

/** The `product_modifier_groups` join — attaches a group to a product, ordered. */
export interface ProductModifierGroupFields {
  product_id: string;
  group_id: string;
  sort: number;
}

export interface ProductModifierGroup extends ProductModifierGroupFields {
  id: string;
  created: string;
  updated: string;
  collectionId: string;
  collectionName: "product_modifier_groups";
}

export type ProductModifierGroupCreate = ProductModifierGroupFields;
export type ProductModifierGroupUpdate = Partial<ProductModifierGroupFields>;
