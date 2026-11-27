import "server-only";
import { requireRole } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Catálogo del comprador. Precios y cantidades se piden como TEXTO (::text) para no pasar por floats.
 * Cada función verifica el rol "buyer" y consulta con RLS (solo cosechas activas + las de sus pedidos).
 */

export type CatalogFilters = { q?: string; canton?: string; minPrice?: string; maxPrice?: string };

export type CatalogListing = {
  id: string;
  unit: string;
  price: string; // "0.55"
  available: string; // "20.000"
  reserved: string;
  harvestDate: string;
  photoUrl: string | null;
  product: { id: string; name: string; category: string };
  producer: { name: string; canton: string | null };
};

type Row = {
  id: string;
  unit: string;
  price: string;
  available: string;
  reserved: string;
  harvest_date: string;
  photo_url: string | null;
  products: { id: string; name: string; category: string };
  profiles: { display_name: string; canton: string | null };
};

const SELECT =
  "id, unit, price:price_per_unit::text, available:qty_available::text, reserved:qty_reserved::text, harvest_date, photo_url, products!inner(id, name, category), profiles!inner(display_name, canton)";

const toListing = (r: Row): CatalogListing => ({
  id: r.id,
  unit: r.unit,
  price: r.price,
  available: r.available,
  reserved: r.reserved,
  harvestDate: r.harvest_date,
  photoUrl: r.photo_url,
  product: r.products,
  producer: { name: r.profiles.display_name, canton: r.profiles.canton },
});

/** "Hoy" en Ecuador (UTC-5) como YYYY-MM-DD, para descartar cosechas vencidas. */
function todayEcuador() {
  return new Date(Date.now() - 5 * 3600_000).toISOString().slice(0, 10);
}

/** Hay stock libre si disponible − reservado > 0 (comparación exacta con enteros en milésimas). */
function hasFreeStock(r: { available: string; reserved: string }) {
  const toMilli = (t: string) => {
    const [i, f = ""] = t.split(".");
    return BigInt(i) * 1000n + BigInt(f.slice(0, 3).padEnd(3, "0"));
  };
  return toMilli(r.available) > toMilli(r.reserved);
}

export async function getCatalog(filters: CatalogFilters): Promise<CatalogListing[]> {
  await requireRole("buyer");
  const supabase = await createSupabaseServerClient();
  let query = supabase
    .from("listings")
    .select(SELECT)
    .eq("status", "active")
    .or(`available_until.is.null,available_until.gte.${todayEcuador()}`)
    .order("price_per_unit", { ascending: true })
    .limit(200);

  // Quitar comodines del texto del usuario: busca el texto tal cual (sin %, _, *, comas ni paréntesis)
  const q = filters.q?.replace(/[%_*,()\\]/g, " ").trim();
  if (q) query = query.ilike("products.name", `%${q}%`);
  if (filters.canton) query = query.eq("profiles.canton", filters.canton);
  if (filters.minPrice) query = query.gte("price_per_unit", filters.minPrice);
  if (filters.maxPrice) query = query.lte("price_per_unit", filters.maxPrice);

  const { data, error } = await query;
  if (error) throw new Error(`No se pudo cargar el catálogo: ${error.message}`);
  return (data as unknown as Row[]).filter(hasFreeStock).map(toListing);
}

/** Cantones con productores (para el filtro). */
export async function getProducerCantons(): Promise<string[]> {
  await requireRole("buyer");
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("profiles").select("canton").eq("role", "producer").not("canton", "is", null);
  if (error) throw new Error(`No se pudieron cargar los cantones: ${error.message}`);
  return [...new Set(data.map((r) => r.canton as string))].sort((a, b) => a.localeCompare(b, "es"));
}

/** Producto + todas sus ofertas con stock libre (para armar el pedido). */
export async function getProductOffers(productId: string) {
  await requireRole("buyer");
  const supabase = await createSupabaseServerClient();
  const [{ data: product, error: pErr }, { data: rows, error: lErr }] = await Promise.all([
    supabase.from("products").select("id, name, category, default_unit").eq("id", productId).maybeSingle(),
    supabase
      .from("listings")
      .select(SELECT)
      .eq("product_id", productId)
      .eq("status", "active")
      .or(`available_until.is.null,available_until.gte.${todayEcuador()}`),
  ]);
  if (pErr || lErr) throw new Error(`No se pudieron cargar las ofertas: ${(pErr ?? lErr)!.message}`);
  if (!product) return null;
  return { product, offers: (rows as unknown as Row[]).filter(hasFreeStock).map(toListing) };
}
