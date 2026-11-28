import "server-only";
import type { User } from "@supabase/supabase-js";
import type { createSupabaseServerClient } from "@/lib/supabase/server";

type Supabase = Awaited<ReturnType<typeof createSupabaseServerClient>>;

/**
 * El trigger handle_new_user crea el perfil solo con role y display_name. La organización y el
 * cantón elegidos al registrarse viajan en user_metadata y se copian aquí, con la sesión del propio
 * usuario (RLS + GRANT por columnas). Solo rellena campos vacíos: nunca pisa lo que ya editó.
 */
export async function applySignupMetadata(supabase: Supabase, user: User) {
  const meta = user.user_metadata ?? {};
  const org = typeof meta.org_name === "string" && meta.org_name.trim() ? meta.org_name.trim().slice(0, 120) : null;
  const canton = typeof meta.canton === "string" && meta.canton.trim() ? meta.canton.trim().slice(0, 60) : null;
  if (!org && !canton) return;

  const { data: profile } = await supabase.from("profiles").select("org_name, canton").eq("id", user.id).maybeSingle();
  if (!profile) return;

  const patch: { org_name?: string; canton?: string } = {};
  if (org && !profile.org_name) patch.org_name = org;
  if (canton && !profile.canton) patch.canton = canton;
  if (Object.keys(patch).length) await supabase.from("profiles").update(patch).eq("id", user.id);
}
