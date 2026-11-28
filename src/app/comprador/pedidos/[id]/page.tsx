import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CircleCheck } from "lucide-react";
import { PageHeader } from "@/components/common/page-header";
import { RefreshButton } from "@/components/common/refresh-button";
import { ClientOnly } from "@/components/common/client-only";
import { ReceiptCard } from "@/components/receipt/receipt-card";
import { PayPanel } from "@/components/solana/pay-panel";
import { SolanaProvider } from "@/components/solana/solana-provider";
import { WalletPlaceholder } from "@/components/solana/wallet-placeholder";
import { StatusBadge, type OrderStatus } from "@/components/common/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getMyOrder } from "@/lib/data/orders";
import { formatQty, formatUSD, formatDateTime } from "@/lib/format";
import { centsToText, lineTotalCents, parseDecimal, PRICE_SCALE, QTY_SCALE } from "@/lib/orders/money";

export const metadata = { title: "Detalle del pedido" };

/** Contorno completo por estado del subpedido (sin barra lateral): se lee qué está pagado y qué quedó fuera. */
const SUPPLIER_EDGE: Record<string, string> = {
  pending: "ring-1 ring-earth/45",
  accepted: "ring-1 ring-primary/40",
  paid: "ring-2 ring-primary/60",
  rejected: "opacity-70",
};

const NEXT_STEP: Record<OrderStatus, string> = {
  pending_suppliers: "Cada productor debe aceptar o rechazar su parte. Mientras tanto, su inventario queda reservado para ti.",
  awaiting_payment: "Todos respondieron. El siguiente paso es pagar en USDC (Devnet) a los productores que aceptaron.",
  paid: "Pagado y verificado en la cadena.",
  cancelled: "Todos los productores rechazaron. No se cobrará nada.",
};


export default async function Page({ params, searchParams }: PageProps<"/comprador/pedidos/[id]">) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  // getMyOrder verifica el rol "buyer" y que el pedido sea suyo.
  const order = await getMyOrder(id);
  if (!order) notFound();
  const isNew = sp.nuevo === "1";

  // Resumen con aritmética exacta (centavos bigint). Lo aceptado (o ya pagado) es lo único que se paga.
  const counts = { accepted: 0, rejected: 0, pending: 0 };
  const sums = { accepted: 0n, rejected: 0n, pending: 0n };
  for (const so of order.supplierOrders) {
    const key = so.status === "paid" ? "accepted" : so.status;
    counts[key] += 1;
    sums[key] += parseDecimal(so.subtotal, PRICE_SCALE);
  }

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
        description={`Creado el ${formatDateTime(order.createdAt)}`}
        action={<StatusBadge key={order.status} status={order.status} className="enter text-sm" />}
      />

      {isNew ? (
        <p role="status" className="mb-4 flex items-start gap-2 rounded-lg bg-primary/10 p-3 text-sm text-primary">
          <CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
          Pedido creado y enviado a {order.supplierOrders.length}{" "}
          {order.supplierOrders.length === 1 ? "productor" : "productores"}. El inventario ya quedó reservado.
        </p>
      ) : null}

      <section
        aria-label="Resumen del pedido"
        className={
          order.status === "paid"
            ? "mb-6 space-y-4 rounded-xl bg-card p-5 ring-2 ring-primary transition-[box-shadow,background-color] duration-300 ease-out md:p-6"
            : "mb-6 space-y-4 rounded-xl bg-card p-5 shadow-card transition-[box-shadow,background-color] duration-300 ease-out md:p-6"
        }
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <p className="max-w-xl text-sm text-muted-foreground">{NEXT_STEP[order.status]}</p>
          <RefreshButton />
        </div>
        <dl className="grid grid-cols-3 gap-2 text-center" data-testid="order-counts">
          <div className="rounded-lg bg-primary/10 p-2">
            <dt className="text-xs text-muted-foreground">Aceptados</dt>
            <dd className="num text-2xl font-light text-primary" data-testid="count-accepted">{counts.accepted}</dd>
          </div>
          <div className="rounded-lg bg-destructive/10 p-2">
            <dt className="text-xs text-muted-foreground">Rechazados</dt>
            <dd className="num text-2xl font-light text-destructive" data-testid="count-rejected">{counts.rejected}</dd>
          </div>
          <div className="rounded-lg bg-secondary p-2">
            <dt className="text-xs text-muted-foreground">Por responder</dt>
            <dd className="num text-2xl font-light" data-testid="count-pending">{counts.pending}</dd>
          </div>
        </dl>
        <div className="flex flex-wrap items-end justify-between gap-3 border-t pt-3">
          <div className="space-y-0.5 text-sm text-muted-foreground">
            {counts.pending > 0 ? (
              <p>
                Por responder: {formatUSD(centsToText(sums.pending))} · Si todos aceptan:{" "}
                <span data-testid="order-total">{formatUSD(centsToText(sums.accepted + sums.pending))}</span>
              </p>
            ) : null}
            {counts.rejected > 0 ? <p>Quedó fuera (rechazado): {formatUSD(centsToText(sums.rejected))}</p> : null}
          </div>
          <div className="text-right">
            <p className="text-sm text-muted-foreground">{order.status === "paid" ? "Pagado" : "Total a pagar (solo lo aceptado)"}</p>
            <p className="num text-3xl font-light tracking-[-0.03em] text-primary" data-testid="to-pay">
              {formatUSD(centsToText(sums.accepted))}
            </p>
          </div>
        </div>
      </section>

      {order.status === "awaiting_payment" ? (
        <Card className="mb-6 shadow-float [--card-spacing:--spacing(6)]" data-testid="pay-section">
          <CardHeader className="gap-2">
            <CardTitle className="text-xl font-light tracking-[-0.02em]">Pagar con USDC (Devnet)</CardTitle>
            <p className="text-sm text-muted-foreground">
              Una sola transacción paga a los {counts.accepted} {counts.accepted === 1 ? "productor" : "productores"} que
              aceptaron. El pedido pasa a «Pagado» solo cuando el servidor lo verifica en la cadena.
            </p>
          </CardHeader>
          <CardContent>
            <SolanaProvider>
              <ClientOnly fallback={<WalletPlaceholder bare />}>
                <PayPanel
                  orderId={order.id}
                  totalText={formatUSD(centsToText(sums.accepted))}
                  pendingSignature={order.receipt.payments.find((p) => p.status === "submitted")?.signature ?? null}
                />
              </ClientOnly>
            </SolanaProvider>
          </CardContent>
        </Card>
      ) : null}

      <div className="mb-6">
        <ReceiptCard receipt={order.receipt} />
      </div>

      <h2 className="mb-4 text-lg font-medium tracking-[-0.01em]">Subpedidos ({order.supplierOrders.length})</h2>
      <div className="grid gap-4 md:grid-cols-2">
        {order.supplierOrders.map((so) => (
          <Card
            key={so.id}
            data-testid="supplier-order"
            data-status={so.status}
            className={SUPPLIER_EDGE[so.status]}
          >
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
                <span className={so.status === "rejected" ? "line-through" : undefined}>{formatUSD(so.subtotal)}</span>
              </p>
              {so.status === "rejected" ? (
                <p className="rounded-md bg-destructive/10 p-2 text-sm text-destructive" data-testid="left-out">
                  Esta parte quedó fuera del pedido: el productor la rechazó y no se cobrará.
                </p>
              ) : null}
            </CardContent>
          </Card>
        ))}
      </div>
    </>
  );
}
