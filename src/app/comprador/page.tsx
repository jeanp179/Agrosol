import Link from "next/link";
import { Search, ShoppingBasket } from "lucide-react";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { ListingCard } from "@/components/listings/listing-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getCatalog, getProducerCantons } from "@/lib/data/catalog";
import { priceSchema } from "@/lib/validation/decimal";

export const metadata = { title: "Catálogo" };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim() ?? "";

/** Precio de filtro: acepta coma o punto; si es inválido se ignora y se avisa. */
function parsePrice(raw: string) {
  if (!raw) return { value: undefined, invalid: false };
  const r = priceSchema.safeParse(raw);
  return r.success ? { value: r.data, invalid: false } : { value: undefined, invalid: true };
}

const selectClass =
  "h-11 w-full rounded-[0.5rem] border border-input bg-background px-3.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm";

export default async function Page({ searchParams }: PageProps<"/comprador">) {
  const sp = await searchParams;
  const q = one(sp.q);
  const canton = one(sp.canton);
  const min = parsePrice(one(sp.min));
  const max = parsePrice(one(sp.max));

  // getCatalog y getProducerCantons verifican el rol "buyer" (requireRole) antes de consultar.
  const [listings, cantons] = await Promise.all([
    getCatalog({ q, canton: canton || undefined, minPrice: min.value, maxPrice: max.value }),
    getProducerCantons(),
  ]);
  const filtered = Boolean(q || canton || min.value || max.value);

  return (
    <>
      <PageHeader title="Buscar productos" description="Cosechas frescas, directo de productores del Azuay." />

      <form method="get" className="mb-8 grid gap-4 rounded-xl bg-card p-5 shadow-card sm:grid-cols-2 md:p-6 lg:grid-cols-[2fr_1fr_1fr_1fr_auto] lg:items-end">
        <div className="space-y-1.5 sm:col-span-2 lg:col-span-1">
          <Label htmlFor="q">Producto</Label>
          <Input id="q" name="q" placeholder="Ej. zanahoria" defaultValue={q} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="canton">Cantón</Label>
          <select id="canton" name="canton" defaultValue={canton} className={selectClass}>
            <option value="">Todos</option>
            {cantons.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="min">Precio mín. (USD)</Label>
          <Input id="min" name="min" inputMode="decimal" placeholder="0,50" defaultValue={one(sp.min)} aria-invalid={min.invalid} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="max">Precio máx. (USD)</Label>
          <Input id="max" name="max" inputMode="decimal" placeholder="1,00" defaultValue={one(sp.max)} aria-invalid={max.invalid} />
        </div>
        <div className="flex gap-2">
          <Button type="submit" size="lg" className="flex-1">
            <Search aria-hidden />
            Buscar
          </Button>
          {filtered ? (
            <Button asChild variant="outline" size="lg">
              <Link href="/comprador">Limpiar</Link>
            </Button>
          ) : null}
        </div>
        {min.invalid || max.invalid ? (
          <p className="text-sm text-destructive sm:col-span-2 lg:col-span-5">
            Un precio del filtro no es válido (usa por ejemplo 0,55); se ignoró.
          </p>
        ) : null}
      </form>

      <p className="mb-3 text-sm text-muted-foreground" role="status">
        {listings.length === 1 ? "1 cosecha disponible" : `${listings.length} cosechas disponibles`}
      </p>

      {listings.length === 0 ? (
        <EmptyState
          icon={ShoppingBasket}
          title={filtered ? "No hay cosechas con esos filtros" : "Aún no hay cosechas publicadas"}
          description={filtered ? "Prueba con otro producto, cantón o rango de precio." : "Vuelve pronto."}
          action={
            filtered ? (
              <Button asChild variant="outline">
                <Link href="/comprador">Ver todo el catálogo</Link>
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {listings.map((l) => (
            <ListingCard
              key={l.id}
              data={{
                productName: l.product.name,
                unit: l.unit,
                pricePerUnit: Number(l.price),
                qtyAvailable: Number(l.available),
                qtyReserved: Number(l.reserved),
                harvestDate: l.harvestDate,
                photoUrl: l.photoUrl,
                producerName: l.producer.name,
                canton: l.producer.canton,
              }}
              footer={
                <Button asChild className="w-full">
                  <Link href={`/comprador/pedido/nuevo?producto=${l.product.id}`}>
                    <ShoppingBasket aria-hidden />
                    Pedir {l.product.name.toLowerCase()}
                  </Link>
                </Button>
              }
            />
          ))}
        </div>
      )}
    </>
  );
}
