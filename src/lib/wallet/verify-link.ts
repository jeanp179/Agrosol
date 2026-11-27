import {
  getBase58Encoder,
  getPublicKeyFromAddress,
  getUtf8Encoder,
  signatureBytes,
  verifySignature,
  type Address,
} from "@solana/kit";
import { buildLinkMessage } from "./link-message";

/**
 * ¿`signature` (base58) es la firma ed25519 de `address` sobre el mensaje de vinculación EXACTO
 * (usuario + dirección + nonce + expiración)? Función pura: se prueba sin red ni DB.
 */
export async function verifyLinkSignature(p: {
  userId: string;
  address: string;
  nonce: string;
  expiresAt: string;
  signature: string;
}): Promise<boolean> {
  try {
    const sig = getBase58Encoder().encode(p.signature);
    if (sig.length !== 64) return false;
    const key = await getPublicKeyFromAddress(p.address as Address);
    const message = buildLinkMessage({ userId: p.userId, address: p.address, nonce: p.nonce, expiresAt: p.expiresAt });
    return await verifySignature(key, signatureBytes(sig), getUtf8Encoder().encode(message));
  } catch {
    return false;
  }
}
