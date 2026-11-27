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

/** Tarjeta de cosecha (productor y comprador). `footer` para acciones (editar, pedir…). */
export function ListingCard({ data, footer, showReserved }: { data: ListingCardData; footer?: ReactNode; showReserved?: boolean }) {
  const free = data.qtyAvailable - data.qtyReserved;
  return (
    <Card className="gap-0 overflow-hidden py-0">
      <ListingPhoto url={data.photoUrl} alt={data.productName} />
      <CardContent className="space-y-2 py-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="font-semibold leading-tight">{data.productName}</h3>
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
        <p className="text-lg font-semibold text-primary">
          {formatUSD(data.pricePerUnit)} <span className="text-sm font-normal text-muted-foreground">/ {data.unit}</span>
        </p>
        <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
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
    </Card>
  );
}
