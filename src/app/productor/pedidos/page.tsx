import { ClipboardList } from "lucide-react";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { listMySupplierOrders } from "@/lib/data/supplier-orders";
import { SupplierOrderCard } from "./supplier-order-card";

export const metadata = { title: "Pedidos recibidos" };

export default async function Page() {
  // listMySupplierOrders verifica el rol "producer" (requireRole). Es la misma fuente que el contador de Inicio.
  const all = await listMySupplierOrders();
  const pending = all.filter((so) => so.status === "pending");
  const answered = all.filter((so) => so.status !== "pending");

  return (
    <>
      <PageHeader title="Pedidos recibidos" description="Acepta o rechaza lo que te piden los compradores." />
      {all.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="No tienes pedidos todavía"
          description="Cuando un restaurante u hotel te pida algo, aparecerá aquí para que lo aceptes o rechaces."
        />
      ) : (
        <div className="space-y-8">
          <section aria-labelledby="por-responder" className="space-y-3">
            <h2 id="por-responder" className="text-lg font-medium tracking-[-0.01em]">
              Por responder ({pending.length})
            </h2>
            {pending.length === 0 ? (
              <p className="text-sm text-muted-foreground">No tienes pedidos pendientes. ¡Todo al día!</p>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {pending.map((so) => (
                  <SupplierOrderCard key={so.id} so={so} />
                ))}
              </div>
            )}
          </section>
          {answered.length > 0 ? (
            <section aria-labelledby="respondidos" className="space-y-3">
              <h2 id="respondidos" className="text-lg font-medium tracking-[-0.01em]">
                Respondidos ({answered.length})
              </h2>
              <div className="grid gap-4 md:grid-cols-2">
                {answered.map((so) => (
                  <SupplierOrderCard key={so.id} so={so} />
                ))}
              </div>
            </section>
          ) : null}
        </div>
      )}
    </>
  );
}
