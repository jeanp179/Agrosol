import { ClipboardList } from "lucide-react";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";

export default function Page() {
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
