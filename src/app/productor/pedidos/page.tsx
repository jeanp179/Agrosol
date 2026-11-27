import { ClipboardList } from "lucide-react";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { requireRole } from "@/lib/auth";

export default async function Page() {
  // Verificación por página (no basta el layout: Next renderiza layout y página en paralelo).
  await requireRole("producer");
  return (
    <>
      <PageHeader
        title="Pedidos recibidos"
        description="Acepta o rechaza los subpedidos de los compradores."
      />
      <EmptyState icon={ClipboardList} title="Nada por aquí todavía" description="No tienes pedidos todavía." />
    </>
  );
}
