import { test } from "node:test";
import assert from "node:assert/strict";
import { buildHashPayload, canonicalJson, computeOrderHash, memoFor } from "@/lib/orders/hash";
import { verifyPayment, type ExpectedPayment, type TxFacts } from "@/lib/payments/verify";

// ---------- hash ----------
test("canonicalJson: claves ordenadas a todo nivel, sin espacios", () => {
  assert.equal(canonicalJson({ b: "2", a: { d: "4", c: "3" } }), '{"a":{"c":"3","d":"4"},"b":"2"}');
  assert.throws(() => canonicalJson({ n: 1 }), /texto para números/);
});

test("hash: mismo pedido ⇒ mismo hash sin importar el orden de entrada; la sal lo cambia", async () => {
  const base = {
    orderId: "o1",
    mint: "MINT",
    totalCents: "18.60",
    suppliers: [
      { supplierOrderId: "s2", producerId: "p2", subtotal: "10.80", items: [{ listingId: "l2", quantity: "18.000", unitPrice: "0.60" }] },
      { supplierOrderId: "s1", producerId: "p3", subtotal: "7.80", items: [{ listingId: "l3", quantity: "12.000", unitPrice: "0.65" }] },
    ],
  };
  const p1 = buildHashPayload(base);
  const p2 = buildHashPayload({ ...base, suppliers: [...base.suppliers].reverse() });
  assert.equal(p1, p2);
  assert.ok(!/\s/.test(p1));
  const salt = "ab".repeat(32);
  const h = await computeOrderHash(p1, salt);
  assert.match(h, /^[0-9a-f]{64}$/);
  assert.notEqual(h, await computeOrderHash(p1, "cd".repeat(32)));
  // Cualquier cambio en el contenido cambia el hash (integridad)
  assert.notEqual(h, await computeOrderHash(p1.replace("10.80", "10.81"), salt));
  assert.equal(memoFor(h), `AGROSOL:v1:${h}`);
  assert.ok(memoFor(h).length <= 80);
});

// ---------- verificación ----------
const MINT = "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU";
const exp: ExpectedPayment = {
  mint: MINT,
  buyerWallet: "BUYER",
  buyerAta: "BUYER_ATA",
  memo: memoFor("f".repeat(64)),
  totalBaseUnits: 18_600_000n,
  payees: [
    { name: "Finca Los Capulíes", wallet: "P2", ata: "P2_ATA", amountBaseUnits: 10_800_000n },
    { name: "Granja Tres Ríos", wallet: "P3", ata: "P3_ATA", amountBaseUnits: 7_800_000n },
  ],
};
const good: TxFacts = {
  err: null,
  signers: ["BUYER"],
  memos: [exp.memo],
  tokenChanges: [
    { account: "BUYER_ATA", mint: MINT, owner: "BUYER", pre: 50_000_000n, post: 31_400_000n },
    { account: "P2_ATA", mint: MINT, owner: "P2", pre: 0n, post: 10_800_000n },
    { account: "P3_ATA", mint: MINT, owner: "P3", pre: 1_000_000n, post: 8_800_000n },
  ],
};
const withChange = (account: string, patch: Partial<TxFacts["tokenChanges"][number]>): TxFacts => ({
  ...good,
  tokenChanges: good.tokenChanges.map((t) => (t.account === account ? { ...t, ...patch } : t)),
});
const rejects = (tx: TxFacts, re: RegExp) => {
  const r = verifyPayment(tx, exp);
  assert.equal(r.ok, false);
  if (!r.ok) assert.match(r.reason, re);
};

test("pago correcto ⇒ verificado", () => assert.deepEqual(verifyPayment(good, exp), { ok: true }));

test("INVÁLIDO: monto incorrecto a un productor", () =>
  rejects(withChange("P2_ATA", { post: 10_700_000n }), /Finca Los Capulíes recibió 10\.70 USDC y debía recibir 10\.80 USDC/));

test("INVÁLIDO: token distinto de USDC (mint equivocado)", () =>
  rejects(withChange("P3_ATA", { mint: "OtroMint1111111111111111111111111111111111" }), /no es USDC Devnet/));

test("INVÁLIDO: memo de otro pedido", () => rejects({ ...good, memos: [memoFor("0".repeat(64))] }, /memo no coincide/));

test("INVÁLIDO: sin memo", () => rejects({ ...good, memos: [] }, /no tiene el memo/));

test("INVÁLIDO: firmada por otra wallet", () => rejects({ ...good, signers: ["ALGUIEN"] }, /no está firmada por tu wallet/));

test("INVÁLIDO: la transacción falló en la cadena", () => rejects({ ...good, err: { InstructionError: [1, "Custom"] } }, /falló/));

test("INVÁLIDO: falta el pago a un productor", () =>
  rejects({ ...good, tokenChanges: good.tokenChanges.filter((t) => t.account !== "P3_ATA") }, /No hubo transferencia de USDC a Granja Tres Ríos/));

test("INVÁLIDO: la cuenta que recibe no es del productor", () =>
  rejects(withChange("P2_ATA", { owner: "ATACANTE" }), /no es de su wallet vinculada/));

test("INVÁLIDO: el comprador no pagó exactamente el total", () =>
  rejects(withChange("BUYER_ATA", { post: 31_300_000n }), /no pagó exactamente el total/));
