import Link from "next/link";
import { ClipboardList, Plus, Sprout } from "lucide-react";
import { PageHeader } from "@/components/common/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getProducerSummary } from "@/lib/data/listings";

export default async function Page() {
  // getProducerSummary verifica el rol "producer" (requireRole) antes de consultar.
  const { profile, activeListings, pendingOrders } = await getProducerSummary();

  return (
    <>
      <PageHeader
        title={`Hola, ${profile.display_name}`}
        description={[profile.org_name, profile.canton].filter(Boolean).join(" · ") || "Tu panel de productor."}
        action={
          <Button asChild>
            <Link href="/productor/cosechas/nueva">
              <Plus aria-hidden />
              Publicar cosecha
            </Link>
          </Button>
        }
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <Link href="/productor/pedidos" className="rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
          <Card className="h-full transition-colors hover:border-primary/40">
            <CardHeader>
              <ClipboardList className="mb-1 size-6 text-earth" aria-hidden />
              <CardTitle className="text-3xl">{pendingOrders}</CardTitle>
              <CardDescription>
                {pendingOrders === 1 ? "Pedido por responder" : "Pedidos por responder"}
              </CardDescription>
            </CardHeader>
          </Card>
        </Link>
        <Link href="/productor/cosechas" className="rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
          <Card className="h-full transition-colors hover:border-primary/40">
            <CardHeader>
              <Sprout className="mb-1 size-6 text-primary" aria-hidden />
              <CardTitle className="text-3xl">{activeListings}</CardTitle>
              <CardDescription>{activeListings === 1 ? "Cosecha publicada" : "Cosechas publicadas"}</CardDescription>
            </CardHeader>
          </Card>
        </Link>
      </div>
    </>
  );
}
