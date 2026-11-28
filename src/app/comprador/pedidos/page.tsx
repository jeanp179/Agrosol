import Link from "next/link";
import { ClipboardList } from "lucide-react";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { StatusBadge } from "@/components/common/status-badge";
import { Button } from "@/components/ui/button";
import { getMyOrders } from "@/lib/data/orders";
import { formatUSD } from "@/lib/format";

export const metadata = { title: "Mis pedidos" };

const day = new Intl.DateTimeFormat("es-EC", { dateStyle: "medium", timeZone: "America/Guayaquil" });

export default async function Page() {
  // getMyOrders verifica el rol "buyer" (requireRole) antes de consultar.
  const orders = await getMyOrders();

  return (
    <>
      <PageHeader
        title="Mis pedidos"
        description="Estado de tus pedidos y de cada productor."
        action={
          <Button asChild>
            <Link href="/comprador">Buscar productos</Link>
          </Button>
        }
      />
      {orders.length === 0 ? (
        <EmptyState icon={ClipboardList} title="Aún no has hecho pedidos" description="Busca un producto en el catálogo para empezar." />
      ) : (
        <ul className="space-y-3">
          {orders.map((o) => {
            const products = [...new Set(o.supplierOrders.flatMap((so) => so.items.map((i) => i.productName)))];
            const accepted = o.supplierOrders.filter((so) => so.status === "accepted" || so.status === "paid").length;
            return (
              <li key={o.id}>
                <Link
                  href={`/comprador/pedidos/${o.id}`}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-card p-5 shadow-card transition-[transform,box-shadow] duration-200 ease-out outline-none hover:-translate-y-0.5 hover:shadow-float focus-visible:ring-3 focus-visible:ring-ring/50 motion-reduce:hover:translate-y-0"
                >
                  <div className="space-y-1">
                    <p className="font-medium">
                      {products.join(", ")} <span className="text-sm font-normal text-muted-foreground">#{o.id.slice(0, 8)}</span>
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {day.format(new Date(o.createdAt))} · {o.supplierOrders.length}{" "}
                      {o.supplierOrders.length === 1 ? "productor" : "productores"} · {accepted} aceptado(s)
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="num text-lg font-normal">{formatUSD(o.total)}</span>
                    <StatusBadge status={o.status} />
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
