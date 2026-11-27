import Link from "next/link";
import { CircleCheck, Pencil, Plus, Sprout } from "lucide-react";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { ListingCard } from "@/components/listings/listing-card";
import { Button } from "@/components/ui/button";
import { getMyListings } from "@/lib/data/listings";

export const metadata = { title: "Mis cosechas" };

const OK_MESSAGES: Record<string, string> = {
  publicada: "Cosecha publicada. Ya aparece en el catálogo de compradores.",
  editada: "Cambios guardados.",
};

export default async function Page({ searchParams }: PageProps<"/productor/cosechas">) {
  // getMyListings verifica el rol "producer" (requireRole) antes de consultar.
  const [listings, { ok }] = await Promise.all([getMyListings(), searchParams]);
  const okMessage = typeof ok === "string" ? OK_MESSAGES[ok] : undefined;

  return (
    <>
      <PageHeader
        title="Mis cosechas"
        description="Lo que tienes publicado para la venta."
        action={
          <Button asChild>
            <Link href="/productor/cosechas/nueva">
              <Plus aria-hidden />
              Publicar cosecha
            </Link>
          </Button>
        }
      />

      {okMessage ? (
        <p role="status" className="mb-4 flex items-center gap-2 rounded-lg bg-primary/10 p-3 text-sm text-primary">
          <CircleCheck className="size-4" aria-hidden />
          {okMessage}
        </p>
      ) : null}

      {listings.length === 0 ? (
        <EmptyState
          icon={Sprout}
          title="Todavía no has publicado cosechas"
          description="Publica tu primera cosecha para que restaurantes y hoteles te compren directamente."
          action={
            <Button asChild>
              <Link href="/productor/cosechas/nueva">Publicar cosecha</Link>
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {listings.map((l) => (
            <ListingCard
              key={l.id}
              showReserved
              data={{
                productName: l.product?.name ?? "Producto",
                category: l.product?.category,
                unit: l.unit,
                pricePerUnit: l.price_per_unit,
                qtyAvailable: l.qty_available,
                qtyReserved: l.qty_reserved,
                harvestDate: l.harvest_date,
                photoUrl: l.photo_url,
                status: l.status,
              }}
              footer={
                <Button asChild variant="outline" size="sm" className="w-full">
                  <Link href={`/productor/cosechas/${l.id}/editar`}>
                    <Pencil aria-hidden />
                    Editar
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
