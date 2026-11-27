import "server-only";
import { type Address } from "@solana/kit";
import { findAssociatedTokenPda, TOKEN_PROGRAM_ADDRESS } from "@solana-program/token";
import { buildHashPayload, computeOrderHash, memoFor } from "@/lib/orders/hash";
import { centsToText, centsToUsdcBaseUnits, parseDecimal, PRICE_SCALE } from "@/lib/orders/money";
import { USDC_DECIMALS, USDC_MINT } from "@/lib/solana/config";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

/**
 * Plan de pago de un pedido "Listo para pagar": a quién, cuánto (unidades base USDC) y con qué memo.
 * Lo usan preparePayment (para construir la tx en el navegador) y /api/payments/verify (para comprobarla).
 * Usa service role: el LLAMADOR debe haber verificado antes que el pedido es del comprador (con RLS).
 */

export type PaymentPlan = {
  orderId: string;
  orderHash: string;
  memo: string;
  mint: string;
  decimals: number;
  buyerWallet: string;
  buyerAta: string;
  totalBaseUnits: bigint;
  payees: {
    supplierOrderId: string;
    name: string;
    wallet: string;
    ata: string;
    amountBaseUnits: bigint;
  }[];
};

export type PlanResult = { ok: true; plan: PaymentPlan } | { ok: false; error: string; code: string };

type SupplierRow = {
  id: string;
  producer_id: string;
  subtotal: string;
  producer: { display_name: string } | null;
  order_items: { listing_id: string; quantity: string; unit_price: string }[];
};

const ata = async (owner: string) =>
  (await findAssociatedTokenPda({ owner: owner as Address, mint: USDC_MINT, tokenProgram: TOKEN_PROGRAM_ADDRESS }))[0];

export async function buildPaymentPlan(orderId: string, buyerId: string): Promise<PlanResult> {
  const admin = createSupabaseAdminClient();

  const { data: order, error: oErr } = await admin
    .from("orders")
    .select("id, buyer_id, status, total:total::text, order_hash, hash_payload, hash_salt")
    .eq("id", orderId)
    .maybeSingle();
  if (oErr) return { ok: false, code: "other", error: `No se pudo leer el pedido: ${oErr.message}` };
  if (!order || order.buyer_id !== buyerId) return { ok: false, code: "not_found", error: "Pedido no encontrado." };
  if (order.status !== "awaiting_payment") {
    return { ok: false, code: "status", error: order.status === "paid" ? "Este pedido ya está pagado." : "El pedido aún no está listo para pagar." };
  }

  const { data: rows, error: sErr } = await admin
    .from("supplier_orders")
    .select("id, producer_id, subtotal:subtotal::text, producer:profiles(display_name), order_items(listing_id, quantity:quantity::text, unit_price:unit_price::text)")
    .eq("order_id", orderId)
    .eq("status", "accepted");
  if (sErr) return { ok: false, code: "other", error: `No se pudieron leer los subpedidos: ${sErr.message}` };
  const accepted = (rows ?? []) as unknown as SupplierRow[];
  if (accepted.length === 0) return { ok: false, code: "status", error: "No hay productores aceptados que pagar." };

  // Wallets vinculadas del comprador y de cada productor aceptado
  const userIds = [buyerId, ...accepted.map((s) => s.producer_id)];
  const { data: wallets, error: wErr } = await admin.from("wallets").select("user_id, address").in("user_id", userIds);
  if (wErr) return { ok: false, code: "other", error: `No se pudieron leer las wallets: ${wErr.message}` };
  const walletOf = new Map((wallets ?? []).map((w) => [w.user_id as string, w.address as string]));

  const buyerWallet = walletOf.get(buyerId);
  if (!buyerWallet) {
    return { ok: false, code: "buyer_wallet", error: "Primero vincula tu wallet en «Wallet» para poder pagar." };
  }
  const missing = accepted.filter((s) => !walletOf.get(s.producer_id)).map((s) => s.producer?.display_name ?? "Productor");
  if (missing.length) {
    return {
      ok: false,
      code: "producer_wallets",
      error: `No se puede pagar todavía: ${missing.join(", ")} no ${missing.length === 1 ? "tiene" : "tienen"} wallet vinculada. Pídeles que la vinculen en su sección «Wallet».`,
    };
  }

  // Montos exactos: subtotal (centavos) → unidades base; el total debe cuadrar con la DB
  const totalCents = accepted.reduce((s, r) => s + parseDecimal(r.subtotal, PRICE_SCALE), 0n);
  if (totalCents !== parseDecimal(order.total, PRICE_SCALE)) {
    return { ok: false, code: "other", error: "El total del pedido no cuadra con los subpedidos aceptados." };
  }

  // order_hash: se calcula UNA vez (con la sal guardada) y se fija solo si aún no existe
  let orderHash = order.order_hash as string | null;
  if (!orderHash) {
    const payload = buildHashPayload({
      orderId,
      mint: USDC_MINT,
      totalCents: centsToText(totalCents),
      suppliers: accepted.map((s) => ({
        supplierOrderId: s.id,
        producerId: s.producer_id,
        subtotal: s.subtotal,
        items: s.order_items.map((it) => ({ listingId: it.listing_id, quantity: it.quantity, unitPrice: it.unit_price })),
      })),
    });
    const hash = await computeOrderHash(payload, order.hash_salt);
    const { data: set } = await admin
      .from("orders")
      .update({ order_hash: hash, hash_payload: payload })
      .eq("id", orderId)
      .is("order_hash", null)
      .eq("status", "awaiting_payment")
      .select("order_hash")
      .maybeSingle();
    if (set) orderHash = set.order_hash;
    else {
      // Otra petición lo fijó al mismo tiempo: usar el guardado
      const { data: again } = await admin.from("orders").select("order_hash").eq("id", orderId).single();
      orderHash = again?.order_hash ?? null;
    }
    if (!orderHash) return { ok: false, code: "other", error: "No se pudo fijar el hash del pedido." };
  }

  const payees = await Promise.all(
    accepted.map(async (s) => {
      const wallet = walletOf.get(s.producer_id)!;
      return {
        supplierOrderId: s.id,
        name: s.producer?.display_name ?? "Productor",
        wallet,
        ata: await ata(wallet),
        amountBaseUnits: centsToUsdcBaseUnits(parseDecimal(s.subtotal, PRICE_SCALE)),
      };
    }),
  );

  return {
    ok: true,
    plan: {
      orderId,
      orderHash,
      memo: memoFor(orderHash),
      mint: USDC_MINT,
      decimals: USDC_DECIMALS,
      buyerWallet,
      buyerAta: await ata(buyerWallet),
      totalBaseUnits: centsToUsdcBaseUnits(totalCents),
      payees: payees.sort((a, b) => a.name.localeCompare(b.name, "es")),
    },
  };
}
