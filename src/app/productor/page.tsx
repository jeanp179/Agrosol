import { Sprout } from "lucide-react";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";

export default function Page() {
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
