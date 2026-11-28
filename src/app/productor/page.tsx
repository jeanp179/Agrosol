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
          <Button asChild size="lg">
            <Link href="/productor/cosechas/nueva">
              <Plus aria-hidden />
              Publicar cosecha
            </Link>
          </Button>
        }
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <Link href="/productor/pedidos" className="rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
          <Card className="h-full transition-[transform,box-shadow] duration-200 ease-out hover:-translate-y-0.5 hover:shadow-float motion-reduce:hover:translate-y-0">
            <CardHeader>
              <span className="mb-2 flex size-11 items-center justify-center rounded-xl bg-accent text-earth">
                <ClipboardList className="size-5" aria-hidden />
              </span>
              <CardTitle className="num text-5xl font-light tracking-[-0.03em]">{pendingOrders}</CardTitle>
              <CardDescription>
                {pendingOrders === 1 ? "Pedido por responder" : "Pedidos por responder"}
              </CardDescription>
            </CardHeader>
          </Card>
        </Link>
        <Link href="/productor/cosechas" className="rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
          <Card className="h-full transition-[transform,box-shadow] duration-200 ease-out hover:-translate-y-0.5 hover:shadow-float motion-reduce:hover:translate-y-0">
            <CardHeader>
              <span className="mb-2 flex size-11 items-center justify-center rounded-xl bg-secondary text-primary">
                <Sprout className="size-5" aria-hidden />
              </span>
              <CardTitle className="num text-5xl font-light tracking-[-0.03em]">{activeListings}</CardTitle>
              <CardDescription>{activeListings === 1 ? "Cosecha publicada" : "Cosechas publicadas"}</CardDescription>
            </CardHeader>
          </Card>
        </Link>
      </div>
    </>
  );
}
