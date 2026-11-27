import "server-only";
import { createClient } from "@supabase/supabase-js";
import { supabasePublicEnv } from "@/lib/supabase/env";

/**
 * Cliente con SERVICE ROLE: salta RLS. SOLO servidor ("server-only" rompe el build si se importa
 * en el navegador). Úsalo únicamente para lo que CLAUDE.md reserva al servidor:
 * nonces de wallet, vincular wallets, fijar order_hash y registrar/verificar pagos.
 * Antes de usarlo, verificar SIEMPRE la sesión y la propiedad con el cliente normal (RLS).
 */
export function createSupabaseAdminClient() {
  const { url } = supabasePublicEnv();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("Falta SUPABASE_SERVICE_ROLE_KEY (solo servidor) en .env.local.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
