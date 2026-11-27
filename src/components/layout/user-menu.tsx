import { LogOut } from "lucide-react";
import { logout } from "@/app/login/actions";
import { Button } from "@/components/ui/button";
import { getCurrentProfile } from "@/lib/auth";

/** Nombre del usuario + botón Salir. Va dentro de <Suspense> porque lee la sesión. */
export async function UserMenu() {
  const profile = await getCurrentProfile();
  if (!profile) return null;
  return (
    <div className="flex items-center gap-2">
      <span className="hidden max-w-40 truncate text-sm text-primary-foreground/85 sm:inline">
        {profile.display_name}
      </span>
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
