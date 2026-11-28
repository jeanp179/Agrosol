"use server";

import { refresh } from "next/cache";
import { getCurrentProfile } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { fieldErrors, type FieldErrors } from "@/lib/validation/listing";
import { profileSchema } from "@/lib/validation/profile";

export type ProfileFormState = {
  ok?: boolean;
  error?: string;
  fieldErrors?: FieldErrors;
  values?: Record<string, string>;
};

const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === "string" ? v : "";
};

/** Edita el perfil del usuario con sesión. RLS (profiles_update_own) + GRANT por columnas lo limitan a su fila. */
export async function updateProfile(_prev: ProfileFormState, fd: FormData): Promise<ProfileFormState> {
  const values = { display_name: str(fd, "display_name"), org_name: str(fd, "org_name"), canton: str(fd, "canton") };
  const profile = await getCurrentProfile();
  if (!profile) return { error: "Tu sesión expiró. Vuelve a iniciar sesión.", values };

  const parsed = profileSchema.safeParse(values);
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error), values };

  const supabase = await createSupabaseServerClient();
  const { error, count } = await supabase
    .from("profiles")
    .update(parsed.data, { count: "exact" })
    .eq("id", profile.id);
  if (error || count !== 1) return { error: "No se pudo guardar el perfil. Intenta de nuevo.", values };

  refresh(); // el nombre de la cabecera y el resto de la página se vuelven a pedir al servidor
  return { ok: true };
}
