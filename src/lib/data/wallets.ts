import "server-only";
import { getCurrentProfile } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** Wallet vinculada del usuario actual (RLS: cada uno ve la suya). */
export async function getMyWallet(): Promise<{ address: string; verifiedAt: string } | null> {
  const me = await getCurrentProfile();
  if (!me) return null;
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from("wallets").select("address, verified_at").eq("user_id", me.id).maybeSingle();
  return data ? { address: data.address, verifiedAt: data.verified_at } : null;
}
