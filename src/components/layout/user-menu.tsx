
import Link from "next/link";
import { LogOut, UserRound } from "lucide-react";
import { logout } from "@/app/login/actions";
import { Button } from "@/components/ui/button";
import { getCurrentProfile, ROLE_HOME } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function UserMenu() {
  const profile = await getCurrentProfile();

  if (!profile) return null;

  // Obtener el usuario autenticado desde Supabase
  const supabase = await createSupabaseServerClient();

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  // Recuperar la fotografía de perfil
  const avatarMetadata = user?.user_metadata?.avatar_url;

  const avatarUrl =
    !error &&
    user?.id === profile.id &&
    typeof avatarMetadata === "string" &&
    avatarMetadata.trim().length > 0
      ? avatarMetadata
      : null;

  return (
    <div className="flex items-center gap-2">
      <Button
        asChild
        size="sm"
        variant="ghost"
        className="max-w-48 text-primary-foreground hover:bg-primary-foreground/15 hover:text-primary-foreground"
      >
        <Link
          href={`${ROLE_HOME[profile.role]}/perfil`}
          aria-label={`Mi perfil (${profile.display_name})`}
        >
          {avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={avatarUrl}
              alt=""
              width={28}
              height={28}
              className="size-7 shrink-0 rounded-full border border-white/70 object-cover shadow-sm"
            />
          ) : (
            <UserRound aria-hidden />
          )}

          <span className="hidden truncate sm:inline">
            {profile.display_name}
          </span>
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
