import Link from "next/link";
import { Sprout } from "lucide-react";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { Button } from "@/components/ui/button";

export default function Page() {
  return (
    <>
      <PageHeader
        title="Mis cosechas"
        description="Lo que tienes publicado para la venta."
        action={
          <Button asChild>
            <Link href="/productor/cosechas/nueva">Publicar cosecha</Link>
          </Button>
        }
      />
      <EmptyState icon={Sprout} title="Nada por aquí todavía" description="Todavía no has publicado cosechas." />
    </>
  );
}
