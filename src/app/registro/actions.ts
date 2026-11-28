"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { ROLE_HOME } from "@/lib/auth";
import { applySignupMetadata } from "@/lib/profile/signup-metadata";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { fieldErrors, type FieldErrors } from "@/lib/validation/listing";
import { signupSchema } from "@/lib/validation/profile";

export type SignupState = {
  error?: string;
  fieldErrors?: FieldErrors;
  values?: Record<string, string>;
  /** Supabase pide confirmar el correo: se muestra «revisa tu correo» en lugar del formulario. */
  checkEmail?: string;
};

const FIELDS = ["role", "display_name", "org_name", "canton", "email"] as const;

/** Mensajes por código de error de Supabase Auth. */
const SIGNUP_ERRORS: Record<string, string> = {
  user_already_exists: "Ya existe una cuenta con ese correo. Inicia sesión.",
  email_exists: "Ya existe una cuenta con ese correo. Inicia sesión.",
  weak_password: "La contraseña es demasiado débil. Usa una más larga o con más variedad.",
  email_address_invalid: "No podemos enviar correos a esa dirección. Usa otro correo.",
  over_email_send_rate_limit:
    "No pudimos enviar el correo de confirmación porque el servicio de correo llegó a su límite por hora. Intenta más tarde.",
  over_request_rate_limit: "Demasiados intentos desde esta conexión. Espera unos minutos y vuelve a intentar.",
  signup_disabled: "El registro de cuentas está desactivado por ahora.",
};

/** Origen de la petición (https://<dominio>), para que el enlace del correo vuelva al mismo despliegue. */
async function requestOrigin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? (host?.startsWith("localhost") ? "http" : "https");
  return host ? `${proto}://${host}` : null;
}

export async function signup(_prev: SignupState, fd: FormData): Promise<SignupState> {
  const raw = Object.fromEntries(FIELDS.map((k) => [k, String(fd.get(k) ?? "")])) as Record<string, string>;
  const parsed = signupSchema.safeParse({ ...raw, password: String(fd.get("password") ?? "") });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error), values: raw };

  const { email, password, role, display_name, org_name, canton } = parsed.data;
  const origin = await requestOrigin();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      // handle_new_user crea el perfil con role y display_name; org_name y canton se copian después
      data: { role, display_name, org_name, canton },
      ...(origin ? { emailRedirectTo: `${origin}/auth/confirm?next=${encodeURIComponent(ROLE_HOME[role])}` } : {}),
    },
  });

  if (error) {
    const message = SIGNUP_ERRORS[error.code ?? ""] ?? "No se pudo crear la cuenta. Intenta de nuevo.";
    return { error: message, values: raw };
  }

  // Sin sesión ⇒ el proyecto exige confirmar el correo (también responde así si el correo ya existía,
  // para no revelar qué cuentas existen).
  if (!data.session || !data.user) return { checkEmail: email };

  await applySignupMetadata(supabase, data.user);
  redirect(ROLE_HOME[role]);
}
