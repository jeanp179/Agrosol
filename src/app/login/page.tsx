import Link from "next/link";
import { Leaf } from "lucide-react";
import { DemoBadge } from "@/components/common/demo-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const metadata = { title: "Iniciar sesión" };

// TODO(tarea 6): conectar con Supabase Auth (email + contraseña) y redirigir según profiles.role.
export default function LoginPage() {
  return (
    <main className="flex flex-1 items-center justify-center bg-secondary/60 px-4 py-10">
      <Card className="w-full max-w-sm">
        <CardHeader className="space-y-2">
          <Link href="/" className="flex items-center gap-2 font-semibold text-primary">
            <Leaf className="size-5" aria-hidden />
            AgroSOL
          </Link>
          <CardTitle className="text-xl">Iniciar sesión</CardTitle>
          <CardDescription>Usa tu correo y contraseña.</CardDescription>
          <DemoBadge className="self-start" />
        </CardHeader>
        <CardContent>
          <form className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">Correo</Label>
              <Input id="email" name="email" type="email" autoComplete="email" required disabled />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Contraseña</Label>
              <Input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                disabled
              />
            </div>
            <Button type="submit" size="lg" className="w-full" disabled>
              Entrar
            </Button>
            <p className="text-center text-xs text-muted-foreground">
              El inicio de sesión se conecta a Supabase en la tarea 6.
            </p>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}
