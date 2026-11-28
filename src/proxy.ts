import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const ROLE_HOME = { producer: "/productor", buyer: "/comprador" } as const;
const PROTECTED: Record<string, keyof typeof ROLE_HOME> = { "/productor": "producer", "/comprador": "buyer" };

/**
 * Proxy (en Next 16 reemplaza a "middleware"). Hace dos cosas:
 * 1. Refresca la sesión de Supabase y escribe las cookies nuevas en la respuesta.
 * 2. Redirección OPTIMISTA por rol, usando el rol guardado en el JWT (user_metadata).
 *    No es la protección real: los layouts verifican el rol contra la tabla profiles (lib/auth.ts)
 *    y RLS protege los datos. Por eso aquí basta con un dato rápido y sin consultar la DB.
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
          response = NextResponse.next({ request });
          for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options);
          // Cabeceras anti-caché que manda @supabase/ssr: una sesión nunca debe quedar en caché de CDN
          for (const [key, value] of Object.entries(headers ?? {})) response.headers.set(key, value);
        },
      },
    },
  );

  // getClaims() verifica el JWT y, si hace falta, refresca la sesión (llama a setAll).
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  const metaRole: unknown = claims?.user_metadata?.role;
  const role: keyof typeof ROLE_HOME | null =
    metaRole === "producer" ? "producer" : metaRole === "buyer" ? "buyer" : null;

  const { pathname } = request.nextUrl;
  const section = Object.keys(PROTECTED).find((p) => pathname === p || pathname.startsWith(`${p}/`));

  const redirectTo = (path: string) => {
    const url = request.nextUrl.clone();
    url.pathname = path;
    url.search = "";
    const r = NextResponse.redirect(url);
    for (const c of response.cookies.getAll()) r.cookies.set(c); // conservar cookies refrescadas
    return r;
  };

  if (section && !claims) return redirectTo("/login");
  if (section && role && PROTECTED[section] !== role) return redirectTo(ROLE_HOME[role]);
  if ((pathname === "/login" || pathname === "/registro") && claims && role) return redirectTo(ROLE_HOME[role]);

  return response;
}

export const config = {
  // Todo menos archivos estáticos e imágenes
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
