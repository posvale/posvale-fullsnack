// Headless domain probe for the FrontRest-adoption tickets (01–08). Exercises the
// pure order/venue/cash logic + the in-memory mock repositories with no backend
// and no browser — the "quick probe" that stands in for a unit runner (this repo
// has none), alongside the later UI-first visual validation. Grows one section
// per ticket as the domain layer lands.
//
// Run it (no TS runner needed) from the repo root — compile this file's graph to
// CommonJS and execute, resolving vue/neverthrow from the app package:
//
//   O=apps/app/.tmp-probe; rm -rf $O
//   ./node_modules/.bin/tsc apps/app/scripts/frontrest-probe.ts --outDir $O \
//     --module commonjs --moduleResolution node --target es2020 --esModuleInterop --skipLibCheck
//   echo '{"type":"commonjs"}' > $O/package.json
//   node $(find $O -name frontrest-probe.js); rm -rf $O
//
// Lives outside src/, so it is not in the app bundle or `check-types`.
import {
  businessDay,
  formatBreakingHour,
  parseBreakingHour,
} from "../src/modules/venue/domain/model/venue";
import {
  canPerform,
  requiresSupervisor,
} from "../src/modules/operators/domain/model/operator";
import { InMemoryOperatorRepository } from "../src/modules/operators/infrastructure/in-memory-operator-repository";
import { seedOperators } from "../src/modules/operators/infrastructure/mock/seed/operators";
import { InMemoryReasonRepository } from "../src/modules/reasons/infrastructure/in-memory-reason-repository";
import { seedReasons } from "../src/modules/reasons/infrastructure/mock/seed/reasons";
import { InMemoryAuditRepository } from "../src/modules/audit/infrastructure/in-memory-audit-repository";
import {
  computeModifier,
  defaultSelection,
} from "../src/modules/catalog/domain/model/product";
import { seedProducts } from "../src/modules/catalog/infrastructure/mock/seed/catalog";
import {
  addLine,
  applyLineDiscount,
  compLine,
  lineGross,
  makeReturnLine,
  type OrderLine,
} from "../src/modules/order/domain/model/order";
import { computeTotals } from "../src/modules/order/domain/model/totals";
import {
  distributeByWeight,
  resolveDiscountCents,
  resolveDiscountMagnitude,
  setPriceToCents,
} from "../src/modules/order/domain/model/discount";
import {
  splitByItem,
  splitEven,
  unitKey,
  SHARED,
} from "../src/modules/order/domain/model/split";
import { resolveTip, tipRoundCents } from "../src/modules/order/domain/model/tip";
import { tenderOrder } from "../src/modules/order/domain/use-cases/tender-order";
import { InMemoryTenderRepository } from "../src/modules/order/infrastructure/in-memory-tender-repository";
import {
  homeRoute,
  offersDirectSale,
  offersTableService,
} from "../src/modules/terminal/domain/model/terminal";
import {
  isPartialPaid,
  mustPersistAsHeld,
  newDirectSale,
  outstandingCents,
  toHeldSale,
  type OpenSale,
} from "../src/modules/service/domain/model/open-sale";
import { InMemoryHeldSaleRepository } from "../src/modules/service/infrastructure/in-memory-held-sale-repository";
import { seedHeldSales } from "../src/modules/service/infrastructure/mock/seed/held-sales";
import {
  buildZSnapshot,
  expectedCash,
  floatWithdrawal,
  sumDenoms,
} from "../src/modules/cash/domain/model/cash-session";
import {
  cashMovementToAudit,
  sumCashMovements,
} from "../src/modules/cash/domain/model/cash-movement";
import { InMemoryCashSessionRepository } from "../src/modules/cash/infrastructure/in-memory-cash-session-repository";
import { seedCashSessions } from "../src/modules/cash/infrastructure/mock/seed/cash-sessions";

let failures = 0;
function check(label: string, ok: boolean, detail = ""): void {
  console.log(`${ok ? "  ok " : " FAIL"}  ${label}${detail ? ` — ${detail}` : ""}`);
  if (!ok) failures++;
}

function section(title: string): void {
  console.log(`\n— ${title} —`);
}

// ---- 01 business day & breaking hour --------------------------------------
function ticket01(): void {
  section("01 business day (breaking hour 05:00 = 300 min)");
  const bh = 300;
  check("28th 23:30 → 28", businessDay("2026-07-28T23:30:00", bh) === "2026-07-28");
  check("29th 03:00 → 28 (night before breaking)", businessDay("2026-07-29T03:00:00", bh) === "2026-07-28");
  check("29th 05:00 → 29 (inclusive at breaking hour)", businessDay("2026-07-29T05:00:00", bh) === "2026-07-29");
  check("29th 06:00 → 29", businessDay("2026-07-29T06:00:00", bh) === "2026-07-29");
  check("midnight rolls back a day", businessDay("2026-07-29T00:00:00", bh) === "2026-07-28");

  section("01 breaking-hour formatting");
  check("format 300 → 05:00", formatBreakingHour(300) === "05:00");
  check("format 540 → 09:00 (disco)", formatBreakingHour(540) === "09:00");
  check("parse 05:00 → 300", parseBreakingHour("05:00") === 300);
  check("parse 09:30 → 570", parseBreakingHour("09:30") === 570);

  section("01 discotheque breaking hour 09:00");
  check("29th 08:00 → 28 (still last night)", businessDay("2026-07-29T08:00:00", 540) === "2026-07-28");
  check("29th 10:00 → 29", businessDay("2026-07-29T10:00:00", 540) === "2026-07-29");
}

// ---- 02 operator / reasons / audit spine ----------------------------------
async function ticket02(): Promise<void> {
  section("02 permissions (two-level, fixed gated set)");
  check("void requires supervisor", requiresSupervisor("void"));
  check("comp requires supervisor", requiresSupervisor("comp"));
  check("supervisor performs discount", canPerform("supervisor", "discount"));
  check("operator blocked on drawer_open", !canPerform("operator", "drawer_open"));

  section("02 operator roster (mock)");
  const ops = new InMemoryOperatorRepository(seedOperators);
  const roster = (await ops.list()).match((r) => r, () => []);
  check("3 active operators seeded", roster.length === 3, `${roster.length}`);
  const ana = (await ops.getByPin("1234")).match((o) => o, () => null);
  check("PIN 1234 → Ana (supervisor)", ana?.name === "Ana" && ana?.level === "supervisor");
  const bad = await ops.getByPin("9999");
  check("unknown PIN → typed NotFound err", bad.isErr());

  section("02 reasons (polymorphic, kind-filtered)");
  const reasons = new InMemoryReasonRepository(seedReasons);
  const discounts = (await reasons.listByKind("discount")).match((r) => r, () => []);
  check("discount reasons only", discounts.length === 4 && discounts.every((r) => r.kind === "discount"));
  const firstDiscount = discounts[0];
  check("discount reason carries valueType", firstDiscount?.kind === "discount" && firstDiscount.valueType === "percent");
  const voids = (await reasons.listByKind("void")).match((r) => r, () => []);
  check("void reasons carry affectsStock", voids.length === 2 && voids[0]?.kind === "void");
  check("reasons sorted by sort", discounts[0]?.sort === 1 && discounts[3]?.sort === 4);

  section("02 audit log (append-only, business-day stamped)");
  const audit = new InMemoryAuditRepository((at) => businessDay(at, 300));
  await audit.append({ terminalId: "t1", actorId: "op_ana", action: "discount", reasonId: "rs_personal", amountCents: 190 });
  await audit.append({ terminalId: "t1", actorId: "op_ana", onBehalfId: "op_beto", action: "comp", amountCents: 950 });
  const log = (await audit.list()).match((e) => e, () => []);
  check("2 events appended", log.length === 2, `${log.length}`);
  check("newest first", log[0]?.action === "comp");
  check("event stamped id + at + businessDay", !!log[0]?.id && !!log[0]?.at && /^\d{4}-\d{2}-\d{2}$/.test(log[0]?.businessDay ?? ""));
  check("override records on_behalf", log[0]?.actorId === "op_ana" && log[0]?.onBehalfId === "op_beto");
}

// ---- 03 sell-formats per article ------------------------------------------
function ticket03(): void {
  section("03 sell-formats (format = required single-select group)");
  const ron = seedProducts.find((p) => p.id === "ron")!;
  const croq = seedProducts.find((p) => p.id === "croquetas")!;

  // Format groups are NOT pre-picked — the POS forces an explicit tap.
  const ronDefault = defaultSelection(ron);
  check("format group left unset by default", ronDefault.radio["formato"] === undefined);

  // Absolute set-price mode overrides the base.
  const chupito = computeModifier(ron, { radio: { formato: "chupito" }, checks: {} });
  check("chupito sets absolute 3,00 €", chupito.price === 300 && chupito.labels.includes("chupito"));
  const copa = computeModifier(ron, { radio: { formato: "copa" }, checks: {} });
  check("copa sets absolute 6,50 €", copa.price === 650);
  const botella = computeModifier(ron, { radio: { formato: "botella" }, checks: {} });
  check("botella sets absolute 30,00 €", botella.price === 3000);

  // Factor mode still works (media ración) and combines with a check delta.
  const media = computeModifier(croq, { radio: { racion: "media" }, checks: { extrajamon: true } });
  check("media ración factor 0.6 → 5,70 €", media.price === Math.round(950 * 0.6) + 200, `${media.price}`);
  check("media + extra labels", media.labels.includes("media ración") && media.labels.includes("extra jamón"));

  // portionFraction reserved, not consumed by pricing.
  check("chupito carries portionFraction slot", ron.mods![0].type === "radio" && ron.mods![0].opts[0].portionFraction === 0.04);
}

/** A two-rate order: 2× café (150, 10%) + 1× vino (320, 21%). */
function sampleOrder(): OrderLine[] {
  let o: OrderLine[] = [];
  o = addLine(o, { productId: "cafe", name: "Café", mods: [], unit: 150, tax: 10 });
  o = addLine(o, { productId: "cafe", name: "Café", mods: [], unit: 150, tax: 10 });
  o = addLine(o, { productId: "vino", name: "Vino", mods: [], unit: 320, tax: 21 });
  return o;
}

/** total must always equal base + Σ VAT — the reconciliation invariant. */
function reconciles(t: ReturnType<typeof computeTotals>): boolean {
  const vat = Object.values(t.taxByRate).reduce((a, b) => a + b, 0);
  return t.base + vat === t.total;
}

// ---- 04 in-service line edits (comp · return) -----------------------------
function ticket04(): void {
  section("04 comp / return (non-merging value acts)");
  const base = sampleOrder(); // 2 lines (café ×2, vino ×1)
  check("plain adds merge (café ×2 is one line)", base.length === 2 && base[0].qty === 2);

  const cafeKey = base[0].key;
  const comped = compLine(base, cafeKey);
  check("comp re-keys the line (non-merge)", comped[0].key !== cafeKey);
  check("comp keeps unit but contributes 0", comped[0].unit === 150 && lineGross(comped[0]) === 0);
  check("comp is visible (still in the order)", comped.length === 2);
  // A later identical add does NOT merge into the comped line.
  const afterAdd = addLine(comped, { productId: "cafe", name: "Café", mods: [], unit: 150, tax: 10 });
  check("add after comp makes a fresh line", afterAdd.length === 3);

  const ret = makeReturnLine({ productId: "vino", name: "Vino", mods: [], unit: 320, tax: 21 }, 1, "rs_devolucion");
  check("return line is negative qty", ret.qty === -1 && lineGross(ret) === -320);
  check("return carries void reason", ret.reasonId === "rs_devolucion");

  const totals = computeTotals(comped);
  check("comped café drops total to just the vino", totals.total === 320, `${totals.total}`);
  check("comp excluded from discountCents", totals.discountCents === 0);
}

// ---- 05 discounts ---------------------------------------------------------
function ticket05(): void {
  section("05 discount math (resolve · set-price · distribute)");
  check("percent 50% of 300 → 150", resolveDiscountCents(300, "percent", 50) === 150);
  check("amount clamped to gross", resolveDiscountCents(300, "amount", 500) === 300);
  check("amount never negative", resolveDiscountCents(300, "amount", -10) === 0);
  check("set price 150→100 on qty 2 → 100", setPriceToCents(150, 2, 100) === 100);
  check("set price floors at 0 (no negative line)", setPriceToCents(150, 1, 999) === 0);
  check("non-modifiable reason applies default as-is", resolveDiscountMagnitude({ modifiable: false, defaultValue: 20, requested: 50 }) === 20);
  check("modifiable clamps upward request to the ceiling", resolveDiscountMagnitude({ modifiable: true, defaultValue: 20, requested: 50 }) === 20);
  check("modifiable allows editing downward", resolveDiscountMagnitude({ modifiable: true, defaultValue: 20, requested: 5 }) === 5);

  const parts = distributeByWeight(100, [300, 320]);
  check("distribute sums exactly to amount", parts[0] + parts[1] === 100, `${parts}`);
  check("largest-remainder favours larger weight", parts[1] === 52 && parts[0] === 48);
  check("zero-weight distribution is all zeros", distributeByWeight(50, [0, 0]).every((x) => x === 0));

  section("05 line discount (reconciles post-discount)");
  // Apply a 50% discount to the café line (gross 300 → appliedCents 150).
  const o = sampleOrder();
  const disc = applyLineDiscount(o, o[0].key, { type: "percent", value: 50, reasonId: "rs_personal", appliedCents: 150 });
  check("discounted line re-keyed (non-merge)", disc[0].key !== o[0].key);
  const dt = computeTotals(disc);
  check("line discount reduces total (620→470)", dt.total === 470, `${dt.total}`);
  check("line discountCents = 150", dt.discountCents === 150);
  check("line-discount totals reconcile", reconciles(dt));

  section("05 order discount (distributed across rates)");
  const ot = computeTotals(sampleOrder(), { type: "amount", value: 100, reasonId: "rs_menudia", appliedCents: 100 });
  check("order discount reduces total (620→520)", ot.total === 520, `${ot.total}`);
  check("order discountCents = 100", ot.discountCents === 100);
  check("order-discount totals reconcile", reconciles(ot));
  const capped = computeTotals(sampleOrder(), { type: "amount", value: 9999, reasonId: "rs_menudia", appliedCents: 9999 });
  check("order discount clamped to order gross", capped.total === 0 && capped.discountCents === 620, `${capped.total}/${capped.discountCents}`);
}

// ---- 06 split bill & tips -------------------------------------------------
async function ticket06(): Promise<void> {
  section("06 even split (penny remainder to earliest)");
  const even = splitEven(1000, 3);
  check("even split sums exactly", even.reduce((a, b) => a + b, 0) === 1000, `${even}`);
  check("earliest ticket takes the remainder", even[0] === 334 && even[1] === 333);

  section("06 by-item split (Compartida bucket)");
  const o = sampleOrder(); // café ×2 (150,10%), vino ×1 (320,21%) — gross 620
  const cafeKey = o[0].key, vinoKey = o[1].key;
  const assignment: Record<string, string> = {
    [unitKey(cafeKey, 0)]: "t1",
    [unitKey(cafeKey, 1)]: "t2",
    [unitKey(vinoKey, 0)]: SHARED,
  };
  const bi = splitByItem(o, ["t1", "t2"], assignment);
  check("all units assigned (guard clear)", bi.unassignedUnits === 0);
  check("shared vino pooled 320", bi.sharedCents === 320);
  check("t1 = own café 150 + shared 160", bi.perTicket["t1"] === 310, `${bi.perTicket["t1"]}`);
  check("sub-tickets sum to order total", bi.perTicket["t1"]! + bi.perTicket["t2"]! === 620);

  const partial = splitByItem(o, ["t1", "t2"], { [unitKey(cafeKey, 0)]: "t1" });
  check("unassigned units block cobro", partial.unassignedUnits === 2, `${partial.unassignedUnits}`);

  section("06 tips (percent · amount · redondeo)");
  check("percent 10% of 620 → 62", resolveTip("percent", 620, { pct: 10 }).amountCents === 62);
  check("fixed amount tip", resolveTip("amount", 620, { amountCents: 100 }).amountCents === 100);
  check("redondeo: change → tip", tipRoundCents(620, 700) === 80);
  check("payment_type % behaves like percent", resolveTip("payment_type", 620, { pct: 5 }).amountCents === 31);

  section("06 tender requires given ≥ total + tip");
  const repo = new InMemoryTenderRepository();
  const ok = await tenderOrder(repo, 620, { method: "cash", givenCents: 700, tip: { method: "round", amountCents: 80 } });
  check("given 700 covers 620 + 80 tip → change 0", ok.match((r) => r.changeCents === 0, () => false));
  const short = await tenderOrder(repo, 620, { method: "cash", givenCents: 650, tip: { method: "amount", amountCents: 80 } });
  check("given 650 < 620 + 80 → validation err", short.isErr());
}

// ---- 07 OpenSale (direct sale · held sale · partial-paid) -----------------
async function ticket07(): Promise<void> {
  section("07 terminal selling mode → home + doors");
  check("counter boots to venta, no Sala", homeRoute("counter") === "venta" && !offersTableService("counter"));
  check("table-service boots to Sala, no direct door", homeRoute("table-service") === "sala" && !offersDirectSale("table-service"));
  check("both offers Sala + direct sale", offersTableService("both") && offersDirectSale("both"));

  section("07 held-sale list (venue-wide)");
  const repo = new InMemoryHeldSaleRepository(seedHeldSales);
  const list = (await repo.list()).match((s) => s, () => []);
  check("seeded held sale present", list.length === 1 && list[0]?.anchor.kind === "alias");
  const parked: OpenSale = { ...newDirectSale("op_beto", "2026-07-28"), id: "os_new", anchor: { kind: "alias", name: "Terraza 2" } };
  await repo.save(parked);
  check("park adds to venue-wide list", ((await repo.list()).match((s) => s.length, () => 0)) === 2);
  await repo.remove("os_new");
  check("settle removes from list", ((await repo.list()).match((s) => s.length, () => 0)) === 1);

  section("07 partial-paid forces persistence (ties 06)");
  const sale = newDirectSale("op_beto", "2026-07-28");
  sale.order = sampleOrder(); // 620
  check("ephemeral direct sale (anchor none) needn't persist yet", !mustPersistAsHeld(sale));
  // Split it and settle only one 310 sub-ticket.
  sale.receipts.push({
    code: "V", lines: [], method: "cash", givenCents: 310, changeCents: 0, localNumber: "B1-1",
    totals: { total: 310, taxByRate: {}, base: 310, discountCents: 0 },
  });
  check("310 of 620 outstanding = 310", outstandingCents(sale) === 310);
  check("partial-paid ephemeral must persist as held", isPartialPaid(sale) && mustPersistAsHeld(sale));
  const held = toHeldSale(sale, "Directa · Ana");
  check("promoted to alias → no longer must-persist", held.anchor.kind === "alias" && !mustPersistAsHeld(held));
}

// ---- 08 cash & close (Z / arqueo · movements) -----------------------------
async function ticket08(): Promise<void> {
  section("08 denomination count + expected (cash-only)");
  const denoms = { 10000: 1, 2000: 2, 500: 3 }; // 100 + 40 + 15 = 155,00 €
  check("sumDenoms grid → 15500", sumDenoms(denoms) === 15500, `${sumDenoms(denoms)}`);
  const expected = expectedCash({ openingFloatCents: 10000, cashReceiptsCents: 5000, cashInCents: 2000, cashOutCents: 3000 });
  check("expected = float + cash + in − out", expected === 14000, `${expected}`);

  section("08 Z snapshot (surplus / shortage)");
  const balanced = buildZSnapshot({ 10000: 1, 2000: 2 }, 14000);
  check("declared 140 vs expected 140 → variance 0", balanced.varianceCents === 0);
  const surplus = buildZSnapshot({ 10000: 1, 2000: 2, 500: 1 }, 14000);
  check("surplus is positive variance", surplus.varianceCents === 500);
  const shortage = buildZSnapshot({ 10000: 1 }, 14000);
  check("shortage is negative variance", shortage.varianceCents === -4000);

  section("08 float keep / withdrawal (save opening balance)");
  check("keep 100 of 250 → withdraw 150", floatWithdrawal(25000, 10000) === 15000);
  check("keep ≥ declared → withdraw 0", floatWithdrawal(8000, 10000) === 0);

  section("08 cash movements → audit (single log)");
  const audit = new InMemoryAuditRepository((at) => businessDay(at, 300));
  await audit.append(cashMovementToAudit({ direction: "out", amountCents: 15000, category: "to_safe", actorId: "op_ana" }, "t_barra1"));
  await audit.append(cashMovementToAudit({ direction: "in", amountCents: 2000, category: "change", actorId: "op_ana" }, "t_barra1"));
  const events = (await audit.list()).match((e) => e, () => []);
  check("movement emitted as cash_out with category", events.some((e) => e.action === "cash_out" && e.category === "to_safe"));
  const sums = sumCashMovements(events);
  check("sumCashMovements → in 2000, out 15000", sums.cashInCents === 2000 && sums.cashOutCents === 15000);

  section("08 session lifecycle (one open per terminal)");
  const repo = new InMemoryCashSessionRepository(seedCashSessions);
  check("seeded open session found", (await repo.getOpen("t_barra1")).isOk());
  const dup = await repo.open({ terminalId: "t_barra1", venueId: "v_lluna", openedBy: "op_beto", businessDay: "2026-07-28", openingFloatCents: 10000 });
  check("second concurrent open → conflict", dup.isErr());
  const openId = (await repo.getOpen("t_barra1")).match((s) => s.id, () => "");
  await repo.close(openId, buildZSnapshot({ 10000: 1 }, 10000), "op_ana");
  check("after Z cut the drawer is closed", (await repo.getOpen("t_barra1")).isErr());
}

async function main(): Promise<void> {
  ticket01();
  await ticket02();
  ticket03();
  ticket04();
  ticket05();
  await ticket06();
  await ticket07();
  await ticket08();
  console.log(`\n${failures === 0 ? "ALL PASS" : failures + " FAILED"}\n`);
  process.exit(failures === 0 ? 0 : 1);
}

void main();
