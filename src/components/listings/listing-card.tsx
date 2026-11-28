import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { ListingPhoto } from "@/components/listings/listing-photo";
import { formatDate, formatQty, formatUSD } from "@/lib/format";
import { cn } from "@/lib/utils";

export type ListingCardData = {
  productName: string;
  category?: string | null;
  unit: string;
  pricePerUnit: number;
  qtyAvailable: number;
  qtyReserved: number;
  harvestDate: string;
  photoUrl: string | null;
  status?: "active" | "paused" | "sold_out";
  producerName?: string | null;
  canton?: string | null;
};

const STATUS = {
  active: { label: "Publicada", className: "bg-primary/15 text-primary" },
  paused: { label: "Pausada", className: "bg-muted text-muted-foreground" },
  sold_out: { label: "Agotada", className: "bg-accent text-accent-foreground" },
} as const;

/**
 * Tarjeta de cosecha (productor y comprador). `footer` para acciones (editar, pedir…).
 * Móvil: fila compacta (miniatura + datos) para que el catálogo sea corto. Desde 640 px: columna.
 */
export function ListingCard({ data, footer, showReserved }: { data: ListingCardData; footer?: ReactNode; showReserved?: boolean }) {
  const free = data.qtyAvailable - data.qtyReserved;
  return (
    <Card className="group/card flex-row gap-0 overflow-hidden py-0 transition-[transform,box-shadow] duration-200 ease-out hover:-translate-y-0.5 hover:shadow-float motion-reduce:hover:translate-y-0 sm:flex-col">
      <ListingPhoto
        url={data.photoUrl}
        alt={data.productName}
        className="w-28 shrink-0 aspect-auto sm:aspect-[16/10] sm:w-full lg:aspect-[4/3]"
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <CardContent className="flex-1 space-y-3 py-4">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="text-lg font-medium leading-tight tracking-[-0.015em]">{data.productName}</h3>
              {data.producerName ? (
                <p className="text-sm text-muted-foreground">
                  {data.producerName}
                  {data.canton ? ` · ${data.canton}` : ""}
                </p>
              ) : data.category ? (
                <p className="text-sm text-muted-foreground">{data.category}</p>
              ) : null}
            </div>
            {data.status ? (
              <Badge className={cn("shrink-0 border-transparent", STATUS[data.status].className)}>
                {STATUS[data.status].label}
              </Badge>
            ) : null}
          </div>
          <p className="num text-2xl font-normal tracking-[-0.02em] text-primary">
            {formatUSD(data.pricePerUnit)} <span className="text-sm font-normal text-muted-foreground">/ {data.unit}</span>
          </p>
          <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 rounded-lg bg-muted/60 p-3 text-sm tabular-nums">
            <dt className="text-muted-foreground">Disponible</dt>
            <dd className="text-right font-medium">{formatQty(free, data.unit)}</dd>
            {showReserved ? (
              <>
                <dt className="text-muted-foreground">Reservado</dt>
                <dd className="text-right">{formatQty(data.qtyReserved, data.unit)}</dd>
              </>
            ) : null}
            <dt className="text-muted-foreground">Cosecha</dt>
            <dd className="text-right">{formatDate(data.harvestDate)}</dd>
          </dl>
        </CardContent>
        {footer ? <CardFooter className="border-t py-3">{footer}</CardFooter> : null}
      </div>
    </Card>
  );
}
