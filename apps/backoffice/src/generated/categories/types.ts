// MOCK STAND-IN — hand-written to the shape `uaikit generate` emits for a flat
// CRUD module (mirrors apps/app/src/generated/contacts/types.ts). The `auto`
// Categorías screen is generated, relation-free CRUD (ADR-0005). When the
// generator runs against the real backend it overwrites this file; the shape is
// already what it will emit, so nothing downstream moves.

/** The `pos_categories` touch-grid category — editable columns. */
export interface CategoryFields {
  name: string;
  sort: number;
  color: string | null;
}

/** A persisted category: fields plus PocketBase system fields. */
export interface Category extends CategoryFields {
  id: string;
  created: string;
  updated: string;
  collectionId: string;
  collectionName: "pos_categories";
}

export type CategoryCreate = CategoryFields;
export type CategoryUpdate = Partial<CategoryFields>;
