import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { ROLE_HOME, type Role } from "@/lib/auth";
import { applySignupMetadata } from "@/lib/profile/signup-metadata";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const OTP_TYPES: EmailOtpType[] = ["signup", "email", "invite", "magiclink", "recovery", "email_change"];

/** Solo rutas internas: evita usar este enlace para redirigir a otro sitio. */
function safeNext(value: string | null) {
  return value && value.startsWith("/") && !value.startsWith("//") && !value.startsWith("/\\") ? value : null;
}

/**
 * Destino del enlace de confirmación que envía Supabase al registrarse. Acepta los dos formatos:
 * - `?code=…` (flujo PKCE de @supabase/ssr, plantilla de correo por defecto);
 * - `?token_hash=…&type=signup` (plantilla personalizada).
 * Abre la sesión, copia organización y cantón del registro al perfil y lleva a la sección del rol.
 */
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;
  const fail = () => NextResponse.redirect(new URL("/registro?error=enlace", url.origin));

  const supabase = await createSupabaseServerClient();
  let ok = false;
  if (code) {
    ok = !(await supabase.auth.exchangeCodeForSession(code)).error;
  } else if (tokenHash && type && OTP_TYPES.includes(type)) {
    ok = !(await supabase.auth.verifyOtp({ type, token_hash: tokenHash })).error;
  }
  if (!ok) return fail();

  const { data } = await supabase.auth.getUser();
  if (!data.user) return fail();
  await applySignupMetadata(supabase, data.user);

  const { data: profile } = await supabase.from("profiles").select("role").eq("id", data.user.id).maybeSingle();
  const home = profile?.role ? ROLE_HOME[profile.role as Role] : "/login";
  return NextResponse.redirect(new URL(safeNext(url.searchParams.get("next")) ?? home, url.origin));
}
