import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/common/page-header";
import { ReceiptCard } from "@/components/receipt/receipt-card";
import { Button } from "@/components/ui/button";
import { getMySupplierOrder } from "@/lib/data/supplier-orders";
import { SupplierOrderCard } from "../supplier-order-card";

export const metadata = { title: "Detalle del pedido" };

export default async function Page({ params }: PageProps<"/productor/pedidos/[id]">) {
  const { id } = await params;
  // getMySupplierOrder verifica el rol "producer" y que el subpedido sea suyo.
  const so = await getMySupplierOrder(id);
  if (!so) notFound();

  return (
    <>
      <Button asChild variant="ghost" size="sm" className="mb-2 -ml-2">
        <Link href="/productor/pedidos">
          <ArrowLeft aria-hidden />
          Pedidos recibidos
        </Link>
      </Button>
      <PageHeader title={`Pedido de ${so.buyer.name}`} description={`Pedido #${so.order.id.slice(0, 8)}`} />
      <div className="grid max-w-5xl gap-6 lg:grid-cols-2">
        <SupplierOrderCard so={so} />
        <ReceiptCard receipt={so.receipt} />
      </div>
    </>
  );
}
