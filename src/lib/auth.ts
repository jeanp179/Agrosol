import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type Role = "producer" | "buyer";

export type Profile = {
  id: string;
  role: Role;
  display_name: string;
  org_name: string | null;
  canton: string | null;
  is_demo: boolean;
};

export const ROLE_HOME: Record<Role, string> = { producer: "/productor", buyer: "/comprador" };

/**
 * Capa de acceso a la sesión (DAL). Verifica el JWT con getClaims() (no confía en la cookie
 * sin verificar) y lee el perfil con RLS. cache() evita repetir la consulta en el mismo render.
 */
export const getCurrentProfile = cache(async (): Promise<Profile | null> => {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (error || !userId) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, role, display_name, org_name, canton, is_demo")
    .eq("id", userId)
    .maybeSingle();
  return (profile as Profile | null) ?? null;
});

/** Verificación AUTORITATIVA del rol en el servidor (el proxy solo hace una redirección optimista). */
export async function requireRole(role: Role): Promise<Profile> {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/login");
  if (profile.role !== role) redirect(ROLE_HOME[profile.role]);
  return profile;
}
