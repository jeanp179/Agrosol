import Link from "next/link";
import { ClipboardList } from "lucide-react";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { Button } from "@/components/ui/button";

export default function Page() {
  return (
    <>
      <PageHeader
        title="Mis pedidos"
        description="Estado de tus pedidos y pagos."
        action={
          <Button asChild>
            <Link href="/comprador">Buscar productos</Link>
          </Button>
        }
      />
      <EmptyState icon={ClipboardList} title="Nada por aquí todavía" description="Aún no has hecho pedidos." />
    </>
  );
}
