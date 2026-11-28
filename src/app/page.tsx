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
    tone: "bg-secondary text-primary",
  },
  {
    href: "/login?rol=comprador",
    icon: ShoppingBasket,
    title: "Soy comprador",
    text: "Restaurantes, hoteles y cafeterías: compra a varios productores en un solo pedido.",
    tone: "bg-accent text-earth",
  },
] as const;

/** Decoración: una hoja trazada con los tokens del tema (sin colores sueltos). */
function LeafOutline({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 200 200"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.25"
      aria-hidden
      className={className}
    >
      <path d="M100 192C34 150 18 86 100 8c82 78 66 142 0 184Z" />
      <path d="M100 192V64" />
      <path d="M100 136 70 106M100 108l30-26M100 88 84 70" />
    </svg>
  );
}

export default function Home() {
  return (
    <main className="flex flex-1 flex-col">
      <section className="relative overflow-hidden bg-primary text-primary-foreground">
        <LeafOutline className="pointer-events-none absolute -right-14 -top-12 size-64 text-primary-foreground/15 md:size-[28rem]" />
        <div className="relative mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 py-14 md:py-24">
          <div className="flex items-center gap-2 text-lg font-semibold">
            <Leaf className="size-6" aria-hidden />
            AgroSOL
          </div>
          <h1 className="max-w-2xl text-3xl font-semibold tracking-tight text-balance md:text-5xl md:leading-[1.1]">
            Del campo a tu cocina, directamente.
          </h1>
          <p className="max-w-xl text-base text-primary-foreground/85 md:text-lg">
            Un solo pedido a varios productores del Azuay, un solo pago en USDC y un comprobante que
            nadie puede alterar.
          </p>
          <DemoBadge className="self-start" />
        </div>
      </section>

      <section className="mx-auto grid w-full max-w-5xl gap-4 px-4 py-10 sm:grid-cols-2 sm:gap-6">
        {ROLES.map(({ href, icon: Icon, title, text, tone }) => (
          <Card key={href} className="justify-between gap-6 border-border/80 shadow-sm transition-shadow hover:shadow-md">
            <CardHeader className="gap-3">
              <div className={`flex size-12 items-center justify-center rounded-xl ${tone}`}>
                <Icon className="size-6" aria-hidden />
              </div>
              <CardTitle className="text-xl">{title}</CardTitle>
              <CardDescription className="text-base leading-relaxed">{text}</CardDescription>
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
