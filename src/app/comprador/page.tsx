import { Search } from "lucide-react";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";

export default function Page() {
  return (
    <>
      <PageHeader
        title="Buscar productos"
        description="Encuentra cosechas frescas de productores del Azuay."
      />
      <EmptyState icon={Search} title="Nada por aquí todavía" description="El catálogo se construye en la tarea 10." />
    </>
  );
}
