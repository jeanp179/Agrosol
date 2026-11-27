import Link from "next/link";
import { Leaf, ShoppingBasket, Sprout } from "lucide-react";
import { DemoBadge } from "@/components/common/demo-badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const ROLES = [
  {
    href: "/login?rol=productor",
    icon: Sprout,
    title: "Soy productor",
    text: "Publica tu cosecha y recibe pagos en dólares digitales, con comprobante verificable.",
  },
  {
    href: "/login?rol=comprador",
    icon: ShoppingBasket,
    title: "Soy comprador",
    text: "Restaurantes, hoteles y cafeterías: compra a varios productores en un solo pedido.",
  },
] as const;

export default function Home() {
  return (
    <main className="flex flex-1 flex-col">
      <section className="bg-primary text-primary-foreground">
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 py-14 md:py-20">
          <div className="flex items-center gap-2 text-lg font-semibold">
            <Leaf className="size-6" aria-hidden />
            AgroSOL
          </div>
          <h1 className="max-w-2xl text-3xl font-semibold tracking-tight text-balance md:text-5xl">
            Del campo a tu cocina, directamente.
          </h1>
          <p className="max-w-xl text-primary-foreground/80 md:text-lg">
            Un solo pedido a varios productores del Azuay, un solo pago en USDC y un comprobante que
            nadie puede alterar.
          </p>
          <DemoBadge className="self-start" />
        </div>
      </section>

      <section className="mx-auto grid w-full max-w-5xl gap-4 px-4 py-10 sm:grid-cols-2">
        {ROLES.map(({ href, icon: Icon, title, text }) => (
          <Card key={href} className="justify-between">
            <CardHeader>
              <div className="mb-2 flex size-11 items-center justify-center rounded-full bg-secondary text-primary">
                <Icon className="size-5" aria-hidden />
              </div>
              <CardTitle className="text-lg">{title}</CardTitle>
              <CardDescription>{text}</CardDescription>
            </CardHeader>
            <div className="px-6">
              <Button asChild size="lg" className="w-full">
                <Link href={href}>Entrar</Link>
              </Button>
            </div>
          </Card>
        ))}
      </section>
    </main>
  );
}
