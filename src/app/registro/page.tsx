import Link from "next/link";
import { Suspense } from "react";
import { BrandLogo } from "@/components/common/brand-logo";
import { DemoBadge } from "@/components/common/demo-badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { RegisterForm } from "./register-form";

export const metadata = { title: "Crear cuenta" };

export default function RegisterPage() {
  return (
    <main className="flex flex-1 items-center justify-center bg-canvas-soft px-5 py-12">
      <Card className="hero-enter w-full max-w-md rounded-2xl shadow-float [--card-spacing:--spacing(7)] md:[--card-spacing:--spacing(9)]">
        <CardHeader className="gap-3">
          <Link
            href="/"
            className="flex w-fit items-center gap-2 rounded-md font-medium tracking-[-0.01em] text-primary outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <BrandLogo variant="login" className="size-16" />
            AgroSOL
          </Link>
          <CardTitle className="mt-2 text-3xl font-light tracking-[-0.02em]">Crear cuenta</CardTitle>
          <CardDescription className="text-base leading-relaxed">
            Para productores del Azuay y negocios que compran directo al productor.
          </CardDescription>
          <DemoBadge className="self-start" />
        </CardHeader>
        <CardContent>
          {/* El formulario lee ?rol= de la URL: Next 16 exige <Suspense> alrededor */}
          <Suspense fallback={<Skeleton className="h-[32rem] w-full rounded-xl" />}>
            <RegisterForm />
          </Suspense>
        </CardContent>
      </Card>
    </main>
  );
}
