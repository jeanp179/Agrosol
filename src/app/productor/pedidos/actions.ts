"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const schema = z.object({ supplierOrderId: z.uuid(), accept: z.boolean() });

export type RespondResult = { ok: true; accepted: boolean } | { ok: false; error: string };

/**
 * Aceptar o rechazar un subpedido con la RPC respond_supplier_order: verifica en la DB que sea mío y
 * siga pendiente; al rechazar libera el inventario reservado; si ya respondieron todos, cierra el pedido
 * (awaiting_payment o cancelled) y fija el total en lo aceptado. Todo en una transacción.
 */
export async function respondToSupplierOrder(input: z.input<typeof schema>): Promise<RespondResult> {
  await requireRole("producer");
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Solicitud inválida." };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("respond_supplier_order", {
    p_supplier_order_id: parsed.data.supplierOrderId,
    p_accept: parsed.data.accept,
  });

  if (error) {
    const msg = error.message;
    if (/ya fue respondido/i.test(msg)) return { ok: false, error: "Este pedido ya fue respondido (quizá desde otra pestaña)." };
    if (/no acepta respuestas/i.test(msg)) return { ok: false, error: "El pedido ya se cerró y no acepta respuestas." };
    if (/no es tuyo|no encontrado/i.test(msg)) return { ok: false, error: "Este pedido no existe o no es tuyo." };
    return { ok: false, error: `No se pudo guardar tu respuesta: ${msg}` };
  }

  refresh(); // la lista, el contador de Inicio y el detalle se vuelven a pedir al servidor
  return { ok: true, accepted: parsed.data.accept };
}
