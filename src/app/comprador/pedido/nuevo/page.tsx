import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ShoppingBasket } from "lucide-react";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { Button } from "@/components/ui/button";
import { getProductOffers } from "@/lib/data/catalog";
import { OrderBuilder } from "./order-builder";

export const metadata = { title: "Nuevo pedido" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function Page({ searchParams }: PageProps<"/comprador/pedido/nuevo">) {
  const sp = await searchParams;
  const productId = typeof sp.producto === "string" ? sp.producto : "";
  const cantidad = typeof sp.cantidad === "string" ? sp.cantidad : "";
  if (!UUID.test(productId)) notFound();

  // getProductOffers verifica el rol "buyer" (requireRole) antes de consultar.
  const data = await getProductOffers(productId);
  if (!data) notFound();
  const { product, offers } = data;

  return (
    <>
      <Button asChild variant="ghost" size="sm" className="mb-2 -ml-2">
        <Link href="/comprador">
          <ArrowLeft aria-hidden />
          Catálogo
        </Link>
      </Button>
      <PageHeader title={`Pedir ${product.name.toLowerCase()}`} description="Un solo pedido, aunque compres a varios productores." />
      {offers.length === 0 ? (
        <EmptyState
          icon={ShoppingBasket}
          title={`No hay ${product.name.toLowerCase()} disponible ahora`}
          description="Los productores todavía no han publicado cosechas de este producto, o ya se vendieron."
          action={
            <Button asChild variant="outline">
              <Link href="/comprador">Volver al catálogo</Link>
            </Button>
          }
        />
      ) : (
        <OrderBuilder
          product={{ id: product.id, name: product.name, unit: product.default_unit }}
          initialQuantity={cantidad}
          offers={offers.map((o) => ({
            id: o.id,
            price: o.price,
            available: o.available,
            reserved: o.reserved,
            harvestDate: o.harvestDate,
            producerName: o.producer.name,
            canton: o.producer.canton,
          }))}
        />
      )}
    </>
  );
}
