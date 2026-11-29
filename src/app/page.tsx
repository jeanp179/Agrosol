import Link from "next/link";
import { ShoppingBasket, Sprout } from "lucide-react";
import { BrandLogo } from "@/components/common/brand-logo";
import { DemoBadge } from "@/components/common/demo-badge";
import { Button } from "@/components/ui/button";
import { fieldGroundStyle } from "@/lib/brand";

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

export default function Home() {
  return (
    <main className="flex flex-1 flex-col bg-canvas-soft">
      <section className="field-ground text-primary-foreground" style={fieldGroundStyle}>
        <div className="hero-enter mx-auto flex w-full max-w-6xl flex-col gap-6 px-5 pt-10 pb-28 md:px-8 md:pt-16 md:pb-40">
          <div className="flex items-center gap-2 text-lg font-medium tracking-[-0.01em]">
            <BrandLogo variant="inicio" className="size-16" />
            AgroSOL
          </div>
          <h1 className="max-w-3xl text-[2.6rem] font-light leading-[1.04] tracking-[-0.03em] text-balance md:text-[4.25rem]">
            Del campo a tu cocina, directamente.
          </h1>
          <p className="max-w-xl text-lg font-light leading-relaxed text-primary-foreground/85 md:text-xl">
            Un solo pedido a varios productores del Azuay, un solo pago en USDC y un comprobante que
            nadie puede alterar.
          </p>
          <DemoBadge className="self-start" />
        </div>
      </section>

      {/* Las tarjetas de rol se apoyan sobre el borde del héroe: una sola composición en capas. */}
      <section className="mx-auto -mt-16 grid w-full max-w-6xl gap-5 px-5 pb-16 md:-mt-24 md:grid-cols-2 md:gap-6 md:px-8 md:pb-24">
        {ROLES.map(({ href, icon: Icon, title, text, tone }) => {
          const isComprador = title === "Soy comprador";

          return (
            <div
              key={href}
              className="group relative flex flex-col justify-between gap-8 overflow-hidden rounded-2xl bg-card p-7 shadow-float transition-[transform,box-shadow] duration-300 ease-out hover:z-20 hover:scale-[1.07] active:scale-[1.07] md:p-9"
            >
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute left-1/2 top-1/2 z-0 size-12 -translate-x-1/2 -translate-y-1/2 scale-0 rounded-full transition-transform duration-500 ease-out group-hover:scale-[16] group-active:scale-[16] ${
                  isComprador ? "bg-[#cdedb3]" : "bg-[#e8f5a5]"
                }`}
              />

              <div className="relative z-10 space-y-4">
                <div className={`flex size-11 items-center justify-center rounded-xl ${tone}`}>
                  <Icon className="size-5" aria-hidden />
                </div>
                <h2 className="text-2xl font-light tracking-[-0.02em] md:text-3xl">{title}</h2>
                <p className="max-w-[46ch] leading-relaxed text-muted-foreground">{text}</p>
              </div>
              <Button asChild size="lg" className="relative z-10 w-full sm:w-auto sm:self-start">
                <Link href={href}>Entrar</Link>
              </Button>
            </div>
          );
        })}
      </section>
    </main>
  );
}
