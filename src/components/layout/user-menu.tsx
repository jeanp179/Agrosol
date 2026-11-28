import Link from "next/link";
import { LogOut, UserRound } from "lucide-react";
import { logout } from "@/app/login/actions";
import { Button } from "@/components/ui/button";
import { getCurrentProfile, ROLE_HOME } from "@/lib/auth";

/** Enlace a «Mi perfil» con el nombre del usuario + botón Salir. Va dentro de <Suspense> porque lee la sesión. */
export async function UserMenu() {
  const profile = await getCurrentProfile();
  if (!profile) return null;
  return (
    <div className="flex items-center gap-2">
      <Button
        asChild
        size="sm"
        variant="ghost"
        className="max-w-48 text-primary-foreground hover:bg-primary-foreground/15 hover:text-primary-foreground"
      >
        <Link href={`${ROLE_HOME[profile.role]}/perfil`} aria-label={`Mi perfil (${profile.display_name})`}>
          <UserRound aria-hidden />
          <span className="hidden truncate sm:inline">{profile.display_name}</span>
        </Link>
      </Button>
      <form action={logout}>
        <Button
          type="submit"
          size="sm"
          variant="ghost"
          className="text-primary-foreground hover:bg-primary-foreground/15 hover:text-primary-foreground"
        >
          <LogOut aria-hidden />
          Salir
        </Button>
      </form>
    </div>
  );
}
