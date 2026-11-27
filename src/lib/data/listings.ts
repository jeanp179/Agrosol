import "server-only";
import { requireRole } from "@/lib/auth";
import { listMySupplierOrders } from "@/lib/data/supplier-orders";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** Capa de datos de cosechas. Cada función verifica el rol y consulta con RLS (sesión del usuario). */

export type Product = { id: string; name: string; default_unit: string; category: string };

export type ListingStatus = "active" | "paused" | "sold_out";

export type Listing = {
  id: string;
  producer_id: string;
  product_id: string;
  unit: string;
  price_per_unit: number;
  qty_available: number;
  qty_reserved: number;
  harvest_date: string;
  available_until: string | null;
  photo_url: string | null;
  status: ListingStatus;
  created_at: string;
  product: { name: string; category: string } | null;
};

const LISTING_COLUMNS =
  "id, producer_id, product_id, unit, price_per_unit, qty_available, qty_reserved, harvest_date, available_until, photo_url, status, created_at, product:products(name, category)";

export async function getProducts(): Promise<Product[]> {
  await requireRole("producer");
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("products").select("id, name, default_unit, category").order("name");
  if (error) throw new Error(`No se pudo cargar el catálogo: ${error.message}`);
  return data as Product[];
}

export async function getMyListings(): Promise<Listing[]> {
  const me = await requireRole("producer");
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("listings")
    .select(LISTING_COLUMNS)
    .eq("producer_id", me.id)
    .order("created_at", { ascending: false });
  if (error) throw new Error(`No se pudieron cargar tus cosechas: ${error.message}`);
  return data as unknown as Listing[];
}

export async function getMyListing(id: string): Promise<Listing | null> {
  const me = await requireRole("producer");
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("listings")
    .select(LISTING_COLUMNS)
    .eq("id", id)
    .eq("producer_id", me.id)
    .maybeSingle();
  if (error) throw new Error(`No se pudo cargar la cosecha: ${error.message}`);
  return data as unknown as Listing | null;
}

export async function getProducerSummary() {
  const me = await requireRole("producer");
  const supabase = await createSupabaseServerClient();
  const [active, supplierOrders] = await Promise.all([
    supabase.from("listings").select("id", { count: "exact", head: true }).eq("producer_id", me.id).eq("status", "active"),
    // MISMA fuente que la lista de /productor/pedidos (no una consulta aparte).
    listMySupplierOrders(),
  ]);
  if (active.error) throw new Error("No se pudo cargar el resumen.");
  return {
    profile: me,
    activeListings: active.count ?? 0,
    pendingOrders: supplierOrders.filter((so) => so.status === "pending").length,
  };
}
