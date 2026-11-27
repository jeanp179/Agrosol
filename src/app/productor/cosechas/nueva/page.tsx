import { Plus } from "lucide-react";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { requireRole } from "@/lib/auth";

export default async function Page() {
  // Verificación por página (no basta el layout: Next renderiza layout y página en paralelo).
  await requireRole("producer");
  return (
    <>
      <PageHeader
        title="Publicar cosecha"
        description="Producto, precio por kg, kg disponibles, fecha de cosecha y foto."
      />
      <EmptyState icon={Plus} title="Nada por aquí todavía" description="El formulario se construye en la tarea 9 (docs/TASKS.md)." />
    </>
  );
}
