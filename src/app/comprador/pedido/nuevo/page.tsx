import { ShoppingBasket } from "lucide-react";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { requireRole } from "@/lib/auth";

export default async function Page() {
  // Verificación por página (no basta el layout: Next renderiza layout y página en paralelo).
  await requireRole("buyer");
  return (
    <>
      <PageHeader
        title="Nuevo pedido"
        description="Indica la cantidad y te proponemos la mejor combinación de productores."
      />
      <EmptyState icon={ShoppingBasket} title="Nada por aquí todavía" description="La combinación de ofertas se construye en las tareas 11 y 13." />
    </>
  );
}
