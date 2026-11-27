import { Receipt } from "lucide-react";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { requireRole } from "@/lib/auth";

export default async function Page({ params }: PageProps<"/productor/pedidos/[id]">) {
  // Verificación por página (no basta el layout: Next renderiza layout y página en paralelo).
  await requireRole("producer");
  const { id } = await params;
  return (
    <>
      <PageHeader
        title={`Detalle del subpedido #${id.slice(0, 8)}`}
        description="Aceptar o rechazar, y comprobante cuando esté pagado."
      />
      <EmptyState icon={Receipt} title="Nada por aquí todavía" description="El detalle se construye en las tareas 14 y 19." />
    </>
  );
}
