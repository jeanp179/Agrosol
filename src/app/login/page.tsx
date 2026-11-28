import Link from "next/link";
import Image from "next/image";
import { DemoBadge } from "@/components/common/demo-badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { LoginForm } from "./login-form";

export const metadata = { title: "Iniciar sesión" };

export default function LoginPage() {
  return (
    <main className="flex flex-1 items-center justify-center bg-canvas-soft px-5 py-12">
      <Card className="hero-enter w-full max-w-md rounded-2xl shadow-float [--card-spacing:--spacing(7)] md:[--card-spacing:--spacing(9)]">
        <CardHeader className="gap-3">
          <Link
            href="/"
            className="flex w-fit items-center gap-2 rounded-md font-medium tracking-[-0.01em] text-primary outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <div className="flex items-center gap-2">
            <Image
              src="/logo.png"
              alt="AgroSOL"
              width={200}
              height={80}
              className="h-16 w-auto object-contain"
            />
            </div>
            AgroSOL
          </Link>
          <CardTitle className="mt-2 text-3xl font-light tracking-[-0.02em]">Iniciar sesión</CardTitle>
          <CardDescription className="text-base leading-relaxed">
            Productores y compradores entran con su correo y contraseña.
          </CardDescription>
          <DemoBadge className="self-start" />
        </CardHeader>
        <CardContent>
          <LoginForm />
          <p className="mt-6 text-center text-sm text-muted-foreground">
            ¿No tienes cuenta?{" "}
            <Link href="/registro" className="font-medium text-primary underline-offset-4 hover:underline">
              Crear cuenta
            </Link>
          </p>
        </CardContent>
      </Card>
    </main>
  );
}
