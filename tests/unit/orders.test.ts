import { test } from "node:test";
import assert from "node:assert/strict";
import { combineOffers, type Offer } from "@/lib/orders/combine";
import {
  centsToText,
  centsToUsdcBaseUnits,
  lineTotalCents,
  milliToText,
  parseDecimal,
} from "@/lib/orders/money";

// Escenario del seed: zanahoria
const SEED: Offer[] = [
  { listingId: "L4", priceCents: 80n, freeMilli: 40_000n, harvestDate: "2026-11-24" }, // la más cara
  { listingId: "L2", priceCents: 60n, freeMilli: 18_000n, harvestDate: "2026-11-25" },
  { listingId: "L1", priceCents: 55n, freeMilli: 20_000n, harvestDate: "2026-11-26" },
  { listingId: "L3", priceCents: 65n, freeMilli: 12_000n, harvestDate: "2026-11-26" },
];

const total = (offers: Offer[], parts: { listingId: string; qtyMilli: bigint }[]) =>
  parts.reduce((s, p) => s + lineTotalCents(offers.find((o) => o.listingId === p.listingId)!.priceCents, p.qtyMilli), 0n);

test("seed: 50 kg = 20 + 18 + 12 por $29.60; la oferta de $0.80 queda fuera", () => {
  const c = combineOffers(SEED, 50_000n);
  assert.deepEqual(
    c.parts.map((p) => [p.listingId, milliToText(p.qtyMilli)]),
    [["L1", "20"], ["L2", "18"], ["L3", "12"]],
  );
  assert.equal(c.missingMilli, 0n);
  assert.equal(centsToText(total(SEED, c.parts)), "29.60");
});

test("una sola oferta alcanza ⇒ un solo productor", () => {
  const c = combineOffers(SEED, 15_000n);
  assert.deepEqual(c.parts, [{ listingId: "L1", qtyMilli: 15_000n }]);
});

test("pide más que el stock total ⇒ toma todo e informa lo que falta", () => {
  const c = combineOffers(SEED, 100_000n);
  assert.equal(c.coveredMilli, 90_000n);
  assert.equal(c.missingMilli, 10_000n);
  assert.equal(c.parts.length, 4);
  assert.equal(c.parts.at(-1)!.listingId, "L4"); // la más cara, al final
});

test("empate de precio: primero la cosecha más fresca", () => {
  const c = combineOffers(
    [
      { listingId: "A", priceCents: 50n, freeMilli: 10_000n, harvestDate: "2026-11-20" },
      { listingId: "B", priceCents: 50n, freeMilli: 10_000n, harvestDate: "2026-11-26" },
    ],
    5_000n,
  );
  assert.equal(c.parts[0].listingId, "B");
});

test("ignora ofertas sin stock libre y cantidades decimales", () => {
  const c = combineOffers(
    [
      { listingId: "vacía", priceCents: 10n, freeMilli: 0n, harvestDate: "2026-11-26" },
      { listingId: "ok", priceCents: 90n, freeMilli: 12_500n, harvestDate: "2026-11-26" },
    ],
    12_500n,
  );
  assert.deepEqual(c.parts, [{ listingId: "ok", qtyMilli: 12_500n }]);
});

test("money: parseo exacto y redondeo igual a Postgres round(q*p, 2)", () => {
  assert.equal(parseDecimal("0.55", 2), 55n);
  assert.equal(parseDecimal("20", 3), 20_000n);
  assert.equal(parseDecimal("12.5", 3), 12_500n);
  assert.equal(parseDecimal("20.000", 3), 20_000n);
  assert.equal(parseDecimal("0.550", 2), 55n); // ceros sobrantes ok
  assert.throws(() => parseDecimal("0.555", 2));
  // 0.333 kg × $0.55 = 0.18315 → 0.18 ; 1.5 kg × $0.55 = 0.825 → 0.83 (half-up)
  assert.equal(lineTotalCents(55n, 333n), 18n);
  assert.equal(lineTotalCents(55n, 1_500n), 83n);
  // 0.1 + 0.2 con floats = 0.30000000000000004; aquí exacto
  assert.equal(centsToText(10n + 20n), "0.30");
});

test("money: centavos → unidades base USDC (6 decimales)", () => {
  assert.equal(centsToUsdcBaseUnits(2960n), 29_600_000n); // $29.60
  assert.equal(centsToUsdcBaseUnits(1n), 10_000n); // 0.01 USDC (prueba de humo)
});
