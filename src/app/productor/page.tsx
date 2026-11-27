import { Sprout } from "lucide-react";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { requireRole } from "@/lib/auth";

export default async function Page() {
  // Verificación por página (no basta el layout: Next renderiza layout y página en paralelo).
  await requireRole("producer");
  return (
    <>
      <PageHeader
        title="Hola, productor"
        description="Tus subpedidos por responder y tus cosechas activas."
      />
      <EmptyState icon={Sprout} title="Nada por aquí todavía" description="Aún no tienes actividad. Publica tu primera cosecha para empezar a recibir pedidos." />
    </>
  );
}
