"use server";

import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { buildPaymentPlan } from "@/lib/payments/plan";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** Plan de pago serializable para el navegador (bigint → texto). */
export type ClientPaymentPlan = {
  orderId: string;
  memo: string;
  mint: string;
  decimals: number;
  buyerWallet: string;
  totalBaseUnits: string;
  payees: { name: string; wallet: string; amountBaseUnits: string }[];
};

export type PrepareResult = { ok: true; plan: ClientPaymentPlan } | { ok: false; error: string };

/**
 * Paso previo a firmar: el SERVIDOR decide a quién pagar, cuánto y con qué memo.
 * El navegador solo construye la transacción con estos datos (no los inventa).
 */
export async function preparePayment(orderId: string): Promise<PrepareResult> {
  const me = await requireRole("buyer");
  if (!z.uuid().safeParse(orderId).success) return { ok: false, error: "Pedido inválido." };

  // Propiedad verificada con RLS (sesión del comprador) antes de usar service role
  const supabase = await createSupabaseServerClient();
  const { data: mine } = await supabase.from("orders").select("id").eq("id", orderId).eq("buyer_id", me.id).maybeSingle();
  if (!mine) return { ok: false, error: "Pedido no encontrado." };

  const r = await buildPaymentPlan(orderId, me.id);
  if (!r.ok) return { ok: false, error: r.error };
  const p = r.plan;
  return {
    ok: true,
    plan: {
      orderId: p.orderId,
      memo: p.memo,
      mint: p.mint,
      decimals: p.decimals,
      buyerWallet: p.buyerWallet,
      totalBaseUnits: p.totalBaseUnits.toString(),
      payees: p.payees.map((x) => ({ name: x.name, wallet: x.wallet, amountBaseUnits: x.amountBaseUnits.toString() })),
    },
  };
}
