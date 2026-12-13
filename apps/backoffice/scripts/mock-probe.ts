// Headless round-trip probe for the mock data layer (ticket 02). Exercises the
// real composables/repositories the screens use — seeded reads, then a
// create → edit → delete round-trip — with no backend and no browser, proving
// edits persist in the reactive in-memory store within a session. Ticket 03 is
// the visual validation; this is the "quick probe" the ticket's Done-when allows.
//
// Run it (no TS runner needed) from the repo root — compile this file's graph to
// CommonJS and execute, resolving vue/neverthrow from the backoffice package:
//
//   O=apps/backoffice/.tmp-probe; rm -rf $O
//   ./node_modules/.bin/tsc apps/backoffice/scripts/mock-probe.ts --outDir $O \
//     --module commonjs --moduleResolution node --target es2020 --esModuleInterop --skipLibCheck
//   echo '{"type":"commonjs"}' > $O/package.json
//   node $(find $O -name mock-probe.js); rm -rf $O
//
// Lives outside src/, so it is not in the app bundle or `check-types`.
import { useProducts } from "../src/modules/products/presentation/useProducts";
import { useCategories } from "../src/generated/categories/useCategories";
import { useStations } from "../src/generated/stations/useStations";
import { useFloor } from "../src/modules/floor/presentation/useFloor";
import { productState } from "../src/modules/products/domain/model/product";

let failures = 0;
function check(label: string, ok: boolean, detail = ""): void {
  console.log(`${ok ? "  ok " : " FAIL"}  ${label}${detail ? ` — ${detail}` : ""}`);
  if (!ok) failures++;
}

async function main(): Promise<void> {
  console.log("\n— seeded reads —");
  const products = useProducts();
  await products.list();
  check("products seeded", products.items.value.length === 14, `${products.items.value.length} rows`);

  const cats = useCategories();
  await cats.list();
  check("categories seeded + sorted", cats.items.value.length === 4 && cats.items.value[0].name === "Entrantes");

  const stations = useStations();
  await stations.list();
  check("stations seeded", stations.items.value.length === 5);

  const floor = useFloor();
  await floor.listZones();
  await floor.listTables("z_baja");
  check("zones seeded", floor.zones.value.length === 3);
  check("planta baja tables", floor.tables.value.length === 11, `${floor.tables.value.length} tables`);

  const arroz = products.items.value.find((p) => p.id === "p_8");
  check("arroz negro is 86'd", !!arroz && productState(arroz) === "eighty_sixed");
  const agua = products.items.value.find((p) => p.id === "p_13");
  check("agua mineral is hidden", !!agua && productState(agua) === "hidden");

  console.log("\n— create → edit → delete round-trip —");
  const created = await products.create({
    sku: null, name: "Probe · Pan con tomate", price_cents: 350, tax_rate: 10,
    category_id: "c_entrantes", station_id: "s_fria", course: "first", allergens: ["Gluten"],
    prep_minutes: 4, half_portion_pct: null, button_color: "#12715A",
    visible_in_pos: true, eighty_sixed_until: null, active: true,
  });
  const newId = created.match((p) => p.id, () => "");
  check("create returned ok + minted id", newId.length === 15, `id=${newId}`);
  await products.list();
  check("create persisted (15 rows)", products.items.value.length === 15);

  const updated = await products.update(newId, { price_cents: 395, visible_in_pos: false });
  check("update returned ok", updated.isOk());
  await products.list();
  const after = products.items.value.find((p) => p.id === newId);
  check("edit persisted", !!after && after.price_cents === 395 && after.visible_in_pos === false);
  check("edit derives hidden state", !!after && productState(after) === "hidden");

  const removed = await products.remove(newId);
  check("delete returned ok", removed.isOk());
  await products.list();
  check("delete persisted (back to 14)", products.items.value.length === 14);

  const missing = await products.update(newId, { price_cents: 1 });
  check("update on deleted id → typed NotFound err", missing.isErr());

  console.log(`\n${failures === 0 ? "ALL PASS" : failures + " FAILED"}\n`);
  process.exit(failures === 0 ? 0 : 1);
}

void main();
