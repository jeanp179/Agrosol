"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { quantitySchema } from "@/lib/validation/decimal";

const createOrderSchema = z.object({
  idempotencyKey: z.uuid("Clave de pedido inválida."),
  items: z
    .array(z.object({ listingId: z.uuid(), quantity: quantitySchema }))
    .min(1, "Agrega al menos un productor al pedido.")
    .max(20, "Máximo 20 productores por pedido."),
});

export type CreateOrderInput = z.input<typeof createOrderSchema>;
export type CreateOrderResult = {
  error: string;
  /** "stock": el inventario cambió ⇒ el cliente recarga las ofertas. */
  kind: "validation" | "stock" | "other";
  listingId?: string;
};

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

/**
 * Crea UN pedido con la RPC create_order (reserva atómica de inventario en la DB).
 * La idempotencyKey la genera el cliente: si llega dos veces (doble clic, reintento), la RPC
 * devuelve el MISMO pedido. Los precios NO vienen del navegador: la RPC los copia de la DB.
 */
export async function createOrder(input: CreateOrderInput): Promise<CreateOrderResult> {
  await requireRole("buyer");
  const parsed = createOrderSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Datos inválidos.", kind: "validation" };

  const supabase = await createSupabaseServerClient();
  const { data: orderId, error } = await supabase.rpc("create_order", {
    p_items: parsed.data.items.map((i) => ({ listing_id: i.listingId, quantity: i.quantity })),
    p_idempotency_key: parsed.data.idempotencyKey,
  });

  if (error || !orderId) {
    const msg = error?.message ?? "";
    const listingId = UUID.exec(msg)?.[0];
    if (/Stock insuficiente|ya no está disponible|no existe/i.test(msg)) {
      const libres = /libres ([\d.]+)/.exec(msg)?.[1];
      return {
        kind: "stock",
        listingId,
        error:
          "El inventario cambió mientras armabas el pedido" +
          (libres !== undefined ? ` (a un productor ahora le quedan ${Number(libres)} disponibles)` : "") +
          ". Actualizamos las ofertas: revisa las cantidades y confirma de nuevo.",
      };
    }
    return { kind: "other", error: `No se pudo crear el pedido: ${msg || "error desconocido"}` };
  }

  redirect(`/comprador/pedidos/${orderId as string}?nuevo=1`);
}
