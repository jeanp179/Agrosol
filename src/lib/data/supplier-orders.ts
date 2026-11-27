import "server-only";
import { cache } from "react";
import { requireRole } from "@/lib/auth";
import type { OrderStatus, SupplierOrderStatus } from "@/components/common/status-badge";
import { toPayments, type ReceiptData } from "@/lib/data/orders";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Subpedidos del PRODUCTOR. Fuente ÚNICA para el contador de Inicio y la lista de /productor/pedidos
 * (antes el contador tenía su propia consulta: ya no). Dinero y cantidades como texto (::text).
 */

export type ProducerSupplierOrder = {
  id: string;
  status: SupplierOrderStatus;
  subtotal: string;
  createdAt: string;
  respondedAt: string | null;
  order: { id: string; status: OrderStatus };
  receipt: ReceiptData;
  buyer: { name: string; org: string | null; canton: string | null };
  items: { id: string; productName: string; unit: string; quantity: string; unitPrice: string }[];
};

type Row = {
  id: string;
  status: SupplierOrderStatus;
  subtotal: string;
  created_at: string;
  responded_at: string | null;
  order: {
    id: string;
    status: OrderStatus;
    order_hash: string | null;
    hash_payload: string | null;
    hash_salt: string;
    payments: Parameters<typeof toPayments>[0];
    buyer: { display_name: string; org_name: string | null; canton: string | null } | null;
  } | null;
  order_items: {
    id: string;
    quantity: string;
    unit_price: string;
    listing: { unit: string; product: { name: string } | null } | null;
  }[];
};

const SELECT = `id, status, subtotal:subtotal::text, created_at, responded_at,
  order:orders(id, status, order_hash, hash_payload, hash_salt,
    payments(status, tx_signature, failure_reason, verified_at, slot, created_at),
    buyer:profiles(display_name, org_name, canton)),
  order_items(id, quantity:quantity::text, unit_price:unit_price::text, listing:listings(unit, product:products(name)))`;

const toModel = (r: Row): ProducerSupplierOrder => ({
  id: r.id,
  status: r.status,
  subtotal: r.subtotal,
  createdAt: r.created_at,
  respondedAt: r.responded_at,
  order: { id: r.order?.id ?? "", status: r.order?.status ?? "pending_suppliers" },
  receipt: {
    orderHash: r.order?.order_hash ?? null,
    hashPayload: r.order?.hash_payload ?? null,
    hashSalt: r.order?.hash_salt ?? "",
    payments: toPayments(r.order?.payments),
  },
  buyer: {
    name: r.order?.buyer?.display_name ?? "Comprador",
    org: r.order?.buyer?.org_name ?? null,
    canton: r.order?.buyer?.canton ?? null,
  },
  items: r.order_items.map((it) => ({
    id: it.id,
    productName: it.listing?.product?.name ?? "Producto",
    unit: it.listing?.unit ?? "kg",
    quantity: it.quantity,
    unitPrice: it.unit_price,
  })),
});

/** Todos mis subpedidos (más recientes primero). cache(): una sola consulta por render. */
export const listMySupplierOrders = cache(async (): Promise<ProducerSupplierOrder[]> => {
  const me = await requireRole("producer");
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("supplier_orders")
    .select(SELECT)
    .eq("producer_id", me.id)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw new Error(`No se pudieron cargar tus pedidos: ${error.message}`);
  return (data as unknown as Row[]).map(toModel);
});

export async function getMySupplierOrder(id: string): Promise<ProducerSupplierOrder | null> {
  const me = await requireRole("producer");
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("supplier_orders")
    .select(SELECT)
    .eq("id", id)
    .eq("producer_id", me.id)
    .maybeSingle();
  if (error) throw new Error(`No se pudo cargar el pedido: ${error.message}`);
  return data ? toModel(data as unknown as Row) : null;
}
