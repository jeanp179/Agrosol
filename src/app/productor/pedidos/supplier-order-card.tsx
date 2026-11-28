import Link from "next/link";
import { FileCheck } from "lucide-react";
import { StatusBadge } from "@/components/common/status-badge";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import type { ProducerSupplierOrder } from "@/lib/data/supplier-orders";
import { formatQty, formatUSD, formatDateTime } from "@/lib/format";
import { centsToText, lineTotalCents, milliToText, parseDecimal, PRICE_SCALE, QTY_SCALE } from "@/lib/orders/money";
import { RespondButtons } from "./respond-buttons";


const RESULT: Partial<Record<ProducerSupplierOrder["status"], string>> = {
  accepted: "Aceptaste este pedido. Falta que el comprador pague en USDC.",
  rejected: "Rechazaste este pedido. El inventario reservado volvió a tu stock.",
  paid: "Pagado y verificado en la cadena.",
};

/** Tarjeta de un subpedido para el productor: comprador, productos, kg, precio, subtotal, fecha y acciones. */
export function SupplierOrderCard({ so }: { so: ProducerSupplierOrder }) {
  const totalMilliByUnit = new Map<string, bigint>();
  for (const it of so.items) {
    totalMilliByUnit.set(it.unit, (totalMilliByUnit.get(it.unit) ?? 0n) + parseDecimal(it.quantity, QTY_SCALE));
  }
  const releaseText = [...totalMilliByUnit].map(([unit, m]) => `${milliToText(m)} ${unit}`).join(" y ");

  return (
    <Card
      data-testid="producer-supplier-order"
      data-id={so.id}
      className={
        so.status === "pending"
          ? "ring-1 ring-earth/45 transition-opacity duration-200 ease-out"
          : so.status === "rejected"
            ? "opacity-75 transition-opacity duration-200 ease-out"
            : so.status === "paid"
              ? "ring-2 ring-primary/60 transition-opacity duration-200 ease-out"
              : "ring-1 ring-primary/40 transition-opacity duration-200 ease-out"
      }
    >
      <CardHeader className="flex flex-row items-start justify-between gap-2">
        <div>
          <CardTitle className="text-base">{so.buyer.name}</CardTitle>
          <p className="text-sm text-muted-foreground">
            {[so.buyer.org, so.buyer.canton].filter(Boolean).join(" · ")}
          </p>
          <p className="text-xs text-muted-foreground">
            Pedido #{so.order.id.slice(0, 8)} · {formatDateTime(so.createdAt)}
          </p>
        </div>
        <StatusBadge status={so.status} />
      </CardHeader>
      <CardContent className="space-y-3">
        <ul className="space-y-1 text-sm">
          {so.items.map((it) => (
            <li key={it.id} className="flex justify-between gap-2">
              <span>
                <strong>{it.productName}</strong>: {formatQty(it.quantity, it.unit)} × {formatUSD(it.unitPrice)}
              </span>
              <span>
                {formatUSD(
                  centsToText(lineTotalCents(parseDecimal(it.unitPrice, PRICE_SCALE), parseDecimal(it.quantity, QTY_SCALE))),
                )}
              </span>
            </li>
          ))}
        </ul>
        <p className="flex justify-between border-t pt-2 font-medium">
          <span>Subtotal</span>
          <span>{formatUSD(so.subtotal)}</span>
        </p>
        {RESULT[so.status] ? <p className="text-sm text-muted-foreground">{RESULT[so.status]}</p> : null}
        {so.receipt.orderHash ? (
          <Link href={`/productor/pedidos/${so.id}`} className="inline-flex items-center gap-1 text-sm text-primary underline-offset-4 hover:underline">
            <FileCheck className="size-4" aria-hidden />
            Ver comprobante
          </Link>
        ) : null}
      </CardContent>
      {so.status === "pending" ? (
        <CardFooter className="border-t pt-4">
          <RespondButtons supplierOrderId={so.id} releaseText={releaseText} />
        </CardFooter>
      ) : null}
    </Card>
  );
}
