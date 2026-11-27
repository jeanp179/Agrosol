/**
 * Hash del pedido (CLAUDE.md): SHA-256( JSON canónico del pedido + hash_salt ).
 * - JSON canónico: claves ordenadas alfabéticamente a todo nivel, sin espacios; números como TEXTO
 *   (así no depende de cómo cada lenguaje formatea decimales).
 * - La sal (32 bytes aleatorios, hex) vive en la DB: sin ella no se puede adivinar el contenido.
 * - En la cadena va solo `AGROSOL:v1:<hash>` (sin datos personales ni comerciales).
 * Funciona igual en el servidor y en el navegador (Web Crypto), para "Verificar integridad".
 */

export const MEMO_PREFIX = "AGROSOL:v1:";

type Json = string | number | boolean | null | Json[] | { [k: string]: Json };

/** JSON con claves ordenadas, recursivo. Los arrays conservan su orden (el constructor los ordena). */
export function canonicalJson(value: Json): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value !== null && typeof value === "object") {
    const keys = Object.keys(value).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`).join(",")}}`;
  }
  if (typeof value === "number") throw new Error("Usa texto para números en el payload canónico");
  return JSON.stringify(value);
}

export async function sha256Hex(text: string): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export const computeOrderHash = (payload: string, saltHex: string) => sha256Hex(payload + saltHex);
export const memoFor = (orderHash: string) => `${MEMO_PREFIX}${orderHash}`;

export type HashPayloadInput = {
  orderId: string;
  mint: string;
  totalCents: string; // "18.60"
  suppliers: {
    supplierOrderId: string;
    producerId: string;
    subtotal: string; // "10.80"
    items: { listingId: string; quantity: string; unitPrice: string }[];
  }[];
};

/**
 * Payload canónico: SOLO lo que se paga (subpedidos aceptados), con ids y montos.
 * Sin nombres ni correos: aunque la sal lo protege, el contenido no tiene datos personales.
 * Las wallets NO entran: se verifican on-chain contra las vinculadas al momento del pago.
 */
export function buildHashPayload(input: HashPayloadInput): string {
  const suppliers = [...input.suppliers]
    .sort((a, b) => (a.supplierOrderId < b.supplierOrderId ? -1 : 1))
    .map((s) => ({
      supplier_order_id: s.supplierOrderId,
      producer_id: s.producerId,
      subtotal_usd: s.subtotal,
      items: [...s.items]
        .sort((a, b) => (a.listingId < b.listingId ? -1 : 1))
        .map((it) => ({ listing_id: it.listingId, quantity: it.quantity, unit_price_usd: it.unitPrice })),
    }));
  return canonicalJson({
    v: "1",
    order_id: input.orderId,
    currency: "USDC",
    mint: input.mint,
    total_usd: input.totalCents,
    suppliers,
  });
}
