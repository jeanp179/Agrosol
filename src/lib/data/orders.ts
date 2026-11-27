import "server-only";
import { requireRole } from "@/lib/auth";
import type { OrderStatus, SupplierOrderStatus } from "@/components/common/status-badge";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** Pedidos del comprador. Dinero y cantidades como TEXTO (::text): nunca floats. */

export type OrderItem = { id: string; quantity: string; unitPrice: string; unit: string; productName: string };

export type SupplierOrder = {
  id: string;
  status: SupplierOrderStatus;
  subtotal: string;
  respondedAt: string | null;
  producer: { name: string; canton: string | null };
  items: OrderItem[];
};

export type PaymentRecord = {
  status: "submitted" | "verified" | "failed";
  signature: string;
  failureReason: string | null;
  verifiedAt: string | null;
  slot: number | null;
  createdAt: string;
};

export type ReceiptData = { orderHash: string | null; hashPayload: string | null; hashSalt: string; payments: PaymentRecord[] };

export type OrderDetail = {
  id: string;
  status: OrderStatus;
  total: string;
  createdAt: string;
  supplierOrders: SupplierOrder[];
  receipt: ReceiptData;
};

type PaymentRow = { status: PaymentRecord["status"]; tx_signature: string; failure_reason: string | null; verified_at: string | null; slot: number | null; created_at: string };

export const toPayments = (rows: PaymentRow[] | null | undefined): PaymentRecord[] =>
  (rows ?? [])
    .map((p) => ({ status: p.status, signature: p.tx_signature, failureReason: p.failure_reason, verifiedAt: p.verified_at, slot: p.slot, createdAt: p.created_at }))
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));

type Row = {
  id: string;
  status: OrderStatus;
  total: string;
  created_at: string;
  order_hash: string | null;
  hash_payload: string | null;
  hash_salt: string;
  payments: PaymentRow[];
  supplier_orders: {
    id: string;
    status: SupplierOrderStatus;
    subtotal: string;
    responded_at: string | null;
    producer: { display_name: string; canton: string | null } | null;
    order_items: {
      id: string;
      quantity: string;
      unit_price: string;
      listing: { unit: string; product: { name: string } | null } | null;
    }[];
  }[];
};

const SELECT = `id, status, total:total::text, created_at, order_hash, hash_payload, hash_salt,
  payments(status, tx_signature, failure_reason, verified_at, slot, created_at),
  supplier_orders(id, status, subtotal:subtotal::text, responded_at,
    producer:profiles(display_name, canton),
    order_items(id, quantity:quantity::text, unit_price:unit_price::text,
      listing:listings(unit, product:products(name))))`;

const toDetail = (r: Row): OrderDetail => ({
  id: r.id,
  status: r.status,
  total: r.total,
  createdAt: r.created_at,
  receipt: { orderHash: r.order_hash, hashPayload: r.hash_payload, hashSalt: r.hash_salt, payments: toPayments(r.payments) },
  supplierOrders: r.supplier_orders
    .map((so) => ({
      id: so.id,
      status: so.status,
      subtotal: so.subtotal,
      respondedAt: so.responded_at,
      producer: { name: so.producer?.display_name ?? "Productor", canton: so.producer?.canton ?? null },
      items: so.order_items.map((it) => ({
        id: it.id,
        quantity: it.quantity,
        unitPrice: it.unit_price,
        unit: it.listing?.unit ?? "kg",
        productName: it.listing?.product?.name ?? "Producto",
      })),
    }))
    .sort((a, b) => a.producer.name.localeCompare(b.producer.name, "es")),
});

export async function getMyOrder(id: string): Promise<OrderDetail | null> {
  const me = await requireRole("buyer");
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("orders").select(SELECT).eq("id", id).eq("buyer_id", me.id).maybeSingle();
  if (error) throw new Error(`No se pudo cargar el pedido: ${error.message}`);
  return data ? toDetail(data as unknown as Row) : null;
}

export async function getMyOrders(): Promise<OrderDetail[]> {
  const me = await requireRole("buyer");
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("orders")
    .select(SELECT)
    .eq("buyer_id", me.id)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw new Error(`No se pudieron cargar tus pedidos: ${error.message}`);
  return (data as unknown as Row[]).map(toDetail);
}
