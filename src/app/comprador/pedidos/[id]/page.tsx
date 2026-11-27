import { Receipt } from "lucide-react";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";

export default async function Page({ params }: PageProps<"/comprador/pedidos/[id]">) {
  const { id } = await params;
  return (
    <>
      <PageHeader
        title={`Detalle del pedido #${id.slice(0, 8)}`}
        description="Respuesta de cada productor, pago y comprobante."
      />
      <EmptyState icon={Receipt} title="Nada por aquí todavía" description="El detalle, pago y comprobante se construyen en las tareas 17 a 19." />
    </>
  );
}
