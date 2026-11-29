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
  avatarUrl?: string;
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

  // 1. Procesar la foto de perfil si el usuario seleccionó una nueva
  let newAvatarUrl: string | undefined;
  const avatarFile = fd.get("avatar");

  if (avatarFile instanceof File && avatarFile.size > 0) {
    if (!avatarFile.type.startsWith("image/")) {
      return { error: "El archivo debe ser una imagen válida (JPG, PNG o WebP).", values };
    }
    if (avatarFile.size > 3 * 1024 * 1024) {
      return { error: "La imagen no puede superar los 3 MB.", values };
    }

    const ext = avatarFile.name.split(".").pop()?.toLowerCase() || "jpg";
    const filePath = `${profile.id}/avatar.${ext}`;

    const { error: uploadError } = await supabase.storage
      .from("avatars")
      .upload(filePath, avatarFile, {
        upsert: true,
        contentType: avatarFile.type,
      });

    if (uploadError) {
      return { error: "No se pudo subir la foto. Verifica el bucket 'avatars' en Supabase.", values };
    }

    const { data: publicData } = supabase.storage.from("avatars").getPublicUrl(filePath);
    // Agregamos ?v=timestamp para evitar que el navegador muestre la foto vieja en caché
    newAvatarUrl = `${publicData.publicUrl}?v=${Date.now()}`;

    const { error: authError } = await supabase.auth.updateUser({
      data: { avatar_url: newAvatarUrl },
    });

    if (authError) {
      return { error: "Se subió la imagen, pero no se pudo vincular a tu cuenta.", values };
    }
  }

  // 2. Actualizar los datos de texto en la tabla profiles
  const { error, count } = await supabase
    .from("profiles")
    .update(parsed.data, { count: "exact" })
    .eq("id", profile.id);
  if (error || count !== 1) return { error: "No se pudo guardar el perfil. Intenta de nuevo.", values };

  refresh();
  return { ok: true, avatarUrl: newAvatarUrl };
}
