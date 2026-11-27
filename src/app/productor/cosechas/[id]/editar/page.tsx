import { notFound } from "next/navigation";
import { PageHeader } from "@/components/common/page-header";
import { ListingPhoto } from "@/components/listings/listing-photo";
import { getMyListing } from "@/lib/data/listings";
import { ListingForm } from "../../listing-form";

export const metadata = { title: "Editar cosecha" };

export default async function Page({ params }: PageProps<"/productor/cosechas/[id]/editar">) {
  const { id } = await params;
  // getMyListing verifica el rol "producer" y que la cosecha sea suya.
  const listing = await getMyListing(id);
  if (!listing) notFound();
  const today = new Date().toISOString().slice(0, 10);
  const productName = listing.product?.name ?? "Producto";

  return (
    <>
      <PageHeader title={`Editar: ${productName}`} description="Cambia precio, cantidad, fechas, estado o foto." />
      <div className="grid gap-8 lg:grid-cols-[1fr_280px]">
        <ListingForm
          mode="edit"
          today={today}
          listing={{
            id: listing.id,
            productName,
            unit: listing.unit,
            price_per_unit: listing.price_per_unit,
            qty_available: listing.qty_available,
            qty_reserved: listing.qty_reserved,
            harvest_date: listing.harvest_date,
            available_until: listing.available_until,
            status: listing.status,
          }}
        />
        <div className="order-first space-y-2 lg:order-none">
          <p className="text-sm font-medium">Foto actual</p>
          <ListingPhoto url={listing.photo_url} alt={productName} className="rounded-xl border" />
        </div>
      </div>
    </>
  );
}
