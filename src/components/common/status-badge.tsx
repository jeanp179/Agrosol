import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

/** Estados definidos en docs/DESIGN.md §4. Deben coincidir con los CHECK de la migración. */
export type OrderStatus = "pending_suppliers" | "awaiting_payment" | "paid" | "cancelled";
export type SupplierOrderStatus = "pending" | "accepted" | "rejected" | "paid";
export type PaymentStatus = "submitted" | "verified" | "failed";
export type AnyStatus = OrderStatus | SupplierOrderStatus | PaymentStatus;

const STATUS: Record<AnyStatus, { label: string; className: string }> = {
  pending_suppliers: {
    label: "Esperando productores",
    className: "bg-secondary text-secondary-foreground",
  },
  awaiting_payment: { label: "Listo para pagar", className: "bg-accent text-accent-foreground" },
  paid: { label: "Pagado", className: "bg-primary text-primary-foreground" },
  cancelled: { label: "Cancelado", className: "bg-muted text-muted-foreground" },
  pending: { label: "Pendiente", className: "bg-secondary text-secondary-foreground" },
  accepted: { label: "Aceptado", className: "bg-primary/15 text-primary" },
  rejected: { label: "Rechazado", className: "bg-destructive/10 text-destructive" },
  submitted: { label: "Verificando pago", className: "bg-accent text-accent-foreground" },
  verified: { label: "Pago verificado", className: "bg-primary text-primary-foreground" },
  failed: { label: "Pago fallido", className: "bg-destructive/10 text-destructive" },
};

export function StatusBadge({ status, className }: { status: AnyStatus; className?: string }) {
  const s = STATUS[status];
  return <Badge className={cn("border-transparent", s.className, className)}>{s.label}</Badge>;
}
