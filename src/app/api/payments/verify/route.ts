import { createSolanaRpc, isSignature, signature as toSignature } from "@solana/kit";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentProfile } from "@/lib/auth";
import { buildPaymentPlan } from "@/lib/payments/plan";
import { extractTxFacts, type RpcTxBase64 } from "@/lib/payments/tx-facts";
import { verifyPayment } from "@/lib/payments/verify";
import { RPC_URL } from "@/lib/solana/config";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * POST /api/payments/verify  { orderId, signature }
 * Verificación SOLO en el servidor (CLAUDE.md). El navegador nunca marca "Pagado".
 * Respuestas: 200 verified · 202 pending (aún no visible en la cadena: reintentar) ·
 *             401/404 · 409 conflicto (firma usada, sin wallets, estado) · 422 rechazado (failure_reason).
 */
// Runtime Node.js (CLAUDE.md): con cacheComponents es el ÚNICO runtime y Next prohíbe declarar
// `export const runtime` (docs: 02-route-segment-config/runtime.md). No agregar esa línea.

const bodySchema = z.object({
  orderId: z.uuid(),
  signature: z.string().refine(isSignature, "Firma de transacción inválida."),
});

const json = (status: number, body: Record<string, unknown>) => NextResponse.json(body, { status });

export async function POST(req: Request) {
  const me = await getCurrentProfile();
  if (!me || me.role !== "buyer") return json(401, { status: "error", reason: "Inicia sesión como comprador." });

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json(400, { status: "error", reason: parsed.error.issues[0]?.message ?? "Solicitud inválida." });
  const { orderId, signature } = parsed.data;

  // Propiedad con RLS (sesión del comprador)
  const supabase = await createSupabaseServerClient();
  const { data: order } = await supabase.from("orders").select("id, status").eq("id", orderId).eq("buyer_id", me.id).maybeSingle();
  if (!order) return json(404, { status: "error", reason: "Pedido no encontrado." });

  const admin = createSupabaseAdminClient(); // payments solo lo escribe el servidor

  // 5. La firma no puede reutilizarse (UNIQUE en la DB; aquí damos un mensaje claro)
  const { data: existing } = await admin
    .from("payments")
    .select("order_id, status, failure_reason")
    .eq("tx_signature", signature)
    .maybeSingle();
  if (existing && existing.order_id !== orderId) {
    return json(409, { status: "rejected", reason: "Esta transacción ya se usó para pagar otro pedido." });
  }
  if (existing?.status === "verified") return json(200, { status: "verified" });
  if (existing?.status === "failed") {
    return json(409, { status: "rejected", reason: `Esta transacción ya fue revisada y rechazada: ${existing.failure_reason}` });
  }
  if (order.status === "paid") return json(409, { status: "rejected", reason: "Este pedido ya está pagado con otra transacción." });

  const planR = await buildPaymentPlan(orderId, me.id);
  if (!planR.ok) return json(409, { status: "rejected", reason: planR.error });
  const plan = planR.plan;

  // Registrar el intento como "submitted" (si no existía)
  if (!existing) {
    const { error: insErr } = await admin.from("payments").insert({
      order_id: orderId,
      tx_signature: signature,
      payer_wallet: plan.buyerWallet,
      amount_base_units: plan.totalBaseUnits.toString(),
      status: "submitted",
    });
    if (insErr && insErr.code !== "23505") return json(500, { status: "error", reason: `No se pudo registrar el pago: ${insErr.message}` });
  }

  // 1. La transacción debe existir con commitment "confirmed" (o finalized)
  const rpc = createSolanaRpc(RPC_URL);
  let rpcTx;
  try {
    rpcTx = await rpc
      .getTransaction(toSignature(signature), { encoding: "base64", maxSupportedTransactionVersion: 1, commitment: "confirmed" })
      .send();
  } catch (e) {
    return json(502, { status: "pending", reason: `No se pudo consultar Solana Devnet: ${e instanceof Error ? e.message : e}` });
  }
  if (!rpcTx) return json(202, { status: "pending", reason: "La transacción aún no aparece confirmada en Devnet." });

  // 2–4. Deltas exactos por productor + mint, firmante = wallet del comprador, memo = order_hash
  const result = verifyPayment(extractTxFacts(rpcTx as unknown as RpcTxBase64), {
    mint: plan.mint,
    buyerWallet: plan.buyerWallet,
    buyerAta: plan.buyerAta,
    memo: plan.memo,
    totalBaseUnits: plan.totalBaseUnits,
    payees: plan.payees.map((p) => ({ name: p.name, wallet: p.wallet, ata: p.ata, amountBaseUnits: p.amountBaseUnits })),
  });

  if (!result.ok) {
    await admin
      .from("payments")
      .update({ status: "failed", failure_reason: result.reason })
      .eq("tx_signature", signature)
      .eq("status", "submitted");
    return json(422, { status: "rejected", reason: result.reason });
  }

  // Todo correcto: la DB registra el pago, marca subpedidos y pedido como "paid" y convierte reserva en venta
  const { error: cErr } = await admin.rpc("confirm_order_payment", {
    p_order_id: orderId,
    p_tx_signature: signature,
    p_payer_wallet: plan.buyerWallet,
    p_amount_base_units: plan.totalBaseUnits.toString(),
    p_slot: Number(rpcTx.slot),
  });
  if (cErr) {
    await admin.from("payments").update({ status: "failed", failure_reason: cErr.message }).eq("tx_signature", signature).eq("status", "submitted");
    return json(422, { status: "rejected", reason: `La base de datos rechazó el pago: ${cErr.message}` });
  }
  return json(200, { status: "verified" });
}
