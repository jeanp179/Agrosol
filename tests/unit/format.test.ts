import { test } from "node:test";
import assert from "node:assert/strict";
import { endSentence, formatDateTime } from "@/lib/format";

test("comprobante: la hora «p. m.» no termina en punto doble", () => {
  const text = endSentence(`Pago verificado por el servidor en Solana Devnet el ${formatDateTime("2026-11-27T20:18:37Z")}`);
  assert.ok(!text.includes(".."), text);
  assert.ok(text.endsWith("."), text);
  assert.match(text, /15:18|3:18/); // 20:18 UTC = 15:18 en Ecuador
});

test("endSentence agrega el punto solo si falta", () => {
  assert.equal(endSentence("Listo"), "Listo.");
  assert.equal(endSentence("Listo."), "Listo.");
  assert.equal(endSentence("a las 3:18 p. m."), "a las 3:18 p. m.");
});
