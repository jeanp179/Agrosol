/**
 * Mensaje que el usuario firma con su wallet para vincularla (no es una transacción: no cuesta nada).
 * Incluye usuario, dirección, nonce de un solo uso y expiración ⇒ una firma no sirve para otra
 * cuenta, otra wallet ni para reutilizarse. El servidor lo reconstruye EXACTO para verificar.
 */
export function buildLinkMessage(p: { userId: string; address: string; nonce: string; expiresAt: string }) {
  return [
    "AgroSOL: vincular esta wallet a mi cuenta.",
    "Esto NO es una transacción y no tiene costo.",
    "",
    `Usuario: ${p.userId}`,
    `Wallet: ${p.address}`,
    `Nonce: ${p.nonce}`,
    `Expira: ${new Date(p.expiresAt).toISOString()}`,
  ].join("\n");
}

export const NONCE_TTL_MS = 5 * 60 * 1000;
