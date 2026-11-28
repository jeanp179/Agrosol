import Link from "next/link";
import { Leaf } from "lucide-react";
import { DemoBadge } from "@/components/common/demo-badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { LoginForm } from "./login-form";

export const metadata = { title: "Iniciar sesión" };

export default function LoginPage() {
  return (
    <main className="flex flex-1 items-center justify-center bg-secondary/60 px-4 py-10">
      <Card className="w-full max-w-sm border-t-4 border-t-primary shadow-md">
        <CardHeader className="space-y-2">
          <Link href="/" className="flex items-center gap-2 font-semibold text-primary">
            <Leaf className="size-5" aria-hidden />
            AgroSOL
          </Link>
          <CardTitle className="text-xl">Iniciar sesión</CardTitle>
          <CardDescription>Productores y compradores entran con su correo y contraseña.</CardDescription>
          <DemoBadge className="self-start" />
        </CardHeader>
        <CardContent>
          <LoginForm />
        </CardContent>
      </Card>
    </main>
  );
}
