import { CollectionStore, type SystemFields } from "./collection-store";
import { seedCategories } from "./seed/categories";
import { seedStations } from "./seed/stations";
import { seedPrinters } from "./seed/printers";
import { seedTerminals } from "./seed/terminals";
import {
  seedModifierGroups,
  seedModifiers,
  seedProductModifierGroups,
} from "./seed/modifiers";
import { seedTariffs, seedTariffPrices } from "./seed/tariffs";

/**
 * The in-memory PocketBase stand-in — one seeded `CollectionStore` per flat
 * config collection, addressed by name like `pb.collection(name)`. This is the
 * mock analog of lib/pb.ts: the shared "database" the generated-shape composables
 * read and write. Seeded once at module load; edits persist for the session.
 *
 * Swapping to the real backend replaces this with `pb` behind the same
 * `.collection(name)` call shape (the deferred generator-neverthrow decision
 * aside — see FRONTEND-ARCHITECTURE.md §3). The bespoke products and
 * floor features do NOT live here; they own their repositories via di/container.
 */
class MockClient {
  private readonly stores = new Map<string, CollectionStore<SystemFields>>();

  constructor() {
    this.register("pos_categories", seedCategories);
    this.register("pos_stations", seedStations);
    this.register("pos_printers", seedPrinters);
    this.register("pos_terminals", seedTerminals);
    this.register("modifier_groups", seedModifierGroups);
    this.register("modifiers", seedModifiers);
    this.register("product_modifier_groups", seedProductModifierGroups);
    this.register("pos_tariffs", seedTariffs);
    this.register("tariff_prices", seedTariffPrices);
  }

  private register<T extends SystemFields>(name: string, seed: T[]): void {
    this.stores.set(name, new CollectionStore<T>(name, seed) as CollectionStore<SystemFields>);
  }

  /** The store for a collection, typed to the caller's record. */
  collection<T extends SystemFields>(name: string): CollectionStore<T> {
    const store = this.stores.get(name);
    if (!store) {
      throw new Error(`Colección mock desconocida: «${name}».`);
    }
    return store as unknown as CollectionStore<T>;
  }

  /**
   * The store for a collection, creating an empty one if absent — the row-data
   * home for a net-new collection created at runtime via the schema editor
   * (ticket 01 seam; exercised by tickets 02/03). Shipped collections are
   * registered up front and never hit this path.
   */
  ensure<T extends SystemFields>(name: string): CollectionStore<T> {
    let store = this.stores.get(name);
    if (!store) {
      store = new CollectionStore<SystemFields>(name, []);
      this.stores.set(name, store);
    }
    return store as unknown as CollectionStore<T>;
  }
}

export const mockClient = new MockClient();
