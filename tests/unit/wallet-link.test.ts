import { test } from "node:test";
import assert from "node:assert/strict";
import { createSignableMessage, generateKeyPairSigner, getBase58Decoder } from "@solana/kit";
import { buildLinkMessage } from "@/lib/wallet/link-message";
import { verifyLinkSignature } from "@/lib/wallet/verify-link";

// Par de claves EFÍMERO, creado en memoria solo para esta prueba (no se guarda en ningún lado).
async function signedLink(overrides: Partial<{ userId: string; nonce: string; expiresAt: string }> = {}) {
  const signer = await generateKeyPairSigner();
  const p = { userId: "user-1", address: signer.address as string, nonce: "a".repeat(64), expiresAt: "2026-11-27T20:00:00.000Z", ...overrides };
  const [sigs] = await signer.signMessages([createSignableMessage(buildLinkMessage(p))]);
  const signature = getBase58Decoder().decode(sigs[signer.address]);
  return { ...p, signature };
}

test("firma correcta del mensaje de vinculación ⇒ válida", async () => {
  assert.equal(await verifyLinkSignature(await signedLink()), true);
});

test("el servidor reconstruye la misma expiración aunque Postgres la devuelva con otro formato", async () => {
  const s = await signedLink();
  assert.equal(await verifyLinkSignature({ ...s, expiresAt: "2026-11-27T20:00:00+00:00" }), true);
});

test("INVÁLIDO: la firma es de otra wallet", async () => {
  const a = await signedLink();
  const b = await signedLink();
  assert.equal(await verifyLinkSignature({ ...a, address: b.address }), false);
});

test("INVÁLIDO: firma hecha para otro usuario (no sirve para robar la vinculación)", async () => {
  const s = await signedLink({ userId: "user-1" });
  assert.equal(await verifyLinkSignature({ ...s, userId: "user-2" }), false);
});

test("INVÁLIDO: otro nonce (no se puede reutilizar una firma vieja)", async () => {
  const s = await signedLink();
  assert.equal(await verifyLinkSignature({ ...s, nonce: "b".repeat(64) }), false);
});

test("INVÁLIDO: firma corrupta o de longitud incorrecta", async () => {
  const s = await signedLink();
  assert.equal(await verifyLinkSignature({ ...s, signature: s.signature.slice(0, -2) + "11" }), false);
  assert.equal(await verifyLinkSignature({ ...s, signature: "abc" }), false);
});
