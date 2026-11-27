import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { supabasePublicEnv } from "@/lib/supabase/env";

/**
 * Cliente Supabase para Server Components, Server Actions y Route Handlers.
 * Usa la sesión del usuario (cookies) ⇒ todas las consultas pasan por RLS.
 * Crear uno NUEVO por request (nunca compartirlo), como exige @supabase/ssr.
 */
export async function createSupabaseServerClient() {
  // Los datos de un usuario NUNCA se pre-renderizan. Además supabase-js usa Date.now() (expiración
  // del token) y Next 16 exige marcar el render como "por request" antes de leer la hora.
  await connection();
  const cookieStore = await cookies();
  const { url, key } = supabasePublicEnv();

  return createServerClient(url, key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) cookieStore.set(name, value, options);
        } catch {
          // En Server Components no se pueden escribir cookies. No pasa nada:
          // src/proxy.ts refresca la sesión en cada request.
        }
      },
    },
  });
}
