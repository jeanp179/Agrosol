import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CircleCheck } from "lucide-react";
import { PageHeader } from "@/components/common/page-header";
import { StatusBadge, type OrderStatus } from "@/components/common/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getMyOrder } from "@/lib/data/orders";
import { formatQty, formatUSD } from "@/lib/format";
import { centsToText, lineTotalCents, parseDecimal, PRICE_SCALE, QTY_SCALE } from "@/lib/orders/money";

export const metadata = { title: "Detalle del pedido" };

const NEXT_STEP: Record<OrderStatus, string> = {
  pending_suppliers: "Cada productor debe aceptar o rechazar su parte. Mientras tanto, su inventario queda reservado para ti.",
  awaiting_payment: "Todos respondieron. El siguiente paso es pagar en USDC (Devnet) a los productores que aceptaron.",
  paid: "Pagado y verificado en la cadena.",
  cancelled: "Todos los productores rechazaron. No se cobrará nada.",
};

const dateTime = new Intl.DateTimeFormat("es-EC", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Guayaquil" });

export default async function Page({ params, searchParams }: PageProps<"/comprador/pedidos/[id]">) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  // getMyOrder verifica el rol "buyer" y que el pedido sea suyo.
  const order = await getMyOrder(id);
  if (!order) notFound();
  const isNew = sp.nuevo === "1";

  return (
    <>
      <Button asChild variant="ghost" size="sm" className="mb-2 -ml-2">
        <Link href="/comprador/pedidos">
          <ArrowLeft aria-hidden />
          Mis pedidos
        </Link>
      </Button>
      <PageHeader
        title={`Pedido #${order.id.slice(0, 8)}`}
        description={`Creado el ${dateTime.format(new Date(order.createdAt))}`}
        action={<StatusBadge status={order.status} className="text-sm" />}
      />

      {isNew ? (
        <p role="status" className="mb-4 flex items-start gap-2 rounded-lg bg-primary/10 p-3 text-sm text-primary">
          <CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
          Pedido creado y enviado a {order.supplierOrders.length}{" "}
          {order.supplierOrders.length === 1 ? "productor" : "productores"}. El inventario ya quedó reservado.
        </p>
      ) : null}

      <div className="mb-6 flex flex-wrap items-end justify-between gap-3 rounded-xl border bg-card p-4">
        <p className="max-w-xl text-sm text-muted-foreground">{NEXT_STEP[order.status]}</p>
        <div className="text-right">
          <p className="text-sm text-muted-foreground">
            {order.status === "pending_suppliers" ? "Total (si todos aceptan)" : "Total"}
          </p>
          <p className="text-2xl font-semibold text-primary" data-testid="order-total">
            {formatUSD(order.total)}
          </p>
        </div>
      </div>

      <h2 className="mb-3 font-semibold">Subpedidos ({order.supplierOrders.length})</h2>
      <div className="grid gap-4 md:grid-cols-2">
        {order.supplierOrders.map((so) => (
          <Card key={so.id} data-testid="supplier-order">
            <CardHeader className="flex flex-row items-start justify-between gap-2">
              <div>
                <CardTitle className="text-base">{so.producer.name}</CardTitle>
                {so.producer.canton ? <p className="text-sm text-muted-foreground">{so.producer.canton}</p> : null}
              </div>
              <StatusBadge status={so.status} />
            </CardHeader>
            <CardContent className="space-y-3">
              <ul className="space-y-1 text-sm">
                {so.items.map((it) => (
                  <li key={it.id} className="flex justify-between gap-2">
                    <span>
                      {it.productName}: {formatQty(it.quantity, it.unit)} × {formatUSD(it.unitPrice)}
                    </span>
                    <span>
                      {formatUSD(
                        centsToText(
                          lineTotalCents(parseDecimal(it.unitPrice, PRICE_SCALE), parseDecimal(it.quantity, QTY_SCALE)),
                        ),
                      )}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="flex justify-between border-t pt-2 font-medium">
                <span>Subtotal</span>
                <span>{formatUSD(so.subtotal)}</span>
              </p>
            </CardContent>
          </Card>
        ))}
      </div>
    </>
  );
}
