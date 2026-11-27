"use server";

import { randomBytes } from "node:crypto";
import { refresh } from "next/cache";
import { isAddress } from "@solana/kit";
import { z } from "zod";
import { getCurrentProfile } from "@/lib/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { buildLinkMessage, NONCE_TTL_MS } from "@/lib/wallet/link-message";
import { verifyLinkSignature } from "@/lib/wallet/verify-link";

const addressSchema = z.string().trim().refine(isAddress, "Dirección de wallet inválida.");

export type NonceResult = { ok: true; message: string; nonce: string } | { ok: false; error: string };
export type LinkResult = { ok: true; address: string } | { ok: false; error: string };

/** Paso 1: el servidor crea un nonce de un solo uso (5 min) y devuelve el mensaje a firmar. */
export async function requestWalletNonce(rawAddress: string): Promise<NonceResult> {
  const me = await getCurrentProfile();
  if (!me) return { ok: false, error: "Inicia sesión para vincular tu wallet." };
  const parsed = addressSchema.safeParse(rawAddress);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const nonce = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + NONCE_TTL_MS).toISOString();
  const admin = createSupabaseAdminClient(); // wallet_nonces no tiene políticas RLS: solo el servidor
  const { error } = await admin.from("wallet_nonces").insert({ user_id: me.id, nonce, expires_at: expiresAt });
  if (error) return { ok: false, error: `No se pudo iniciar la vinculación: ${error.message}` };

  return { ok: true, nonce, message: buildLinkMessage({ userId: me.id, address: parsed.data, nonce, expiresAt }) };
}

const linkSchema = z.object({
  address: addressSchema,
  nonce: z.string().regex(/^[0-9a-f]{64}$/, "Nonce inválido."),
  signature: z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{64,90}$/, "Firma inválida."),
});

/** Paso 2: el servidor consume el nonce, verifica la firma ed25519 y guarda la dirección. */
export async function linkWallet(input: z.input<typeof linkSchema>): Promise<LinkResult> {
  const me = await getCurrentProfile();
  if (!me) return { ok: false, error: "Inicia sesión para vincular tu wallet." };
  const parsed = linkSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const { address, nonce, signature } = parsed.data;
  const admin = createSupabaseAdminClient();

  // Un solo uso: marcarlo usado SOLO si es mío, no se usó y no expiró (atómico en una sola sentencia)
  const { data: used, error: nErr } = await admin
    .from("wallet_nonces")
    .update({ used_at: new Date().toISOString() })
    .eq("nonce", nonce)
    .eq("user_id", me.id)
    .is("used_at", null)
    .gt("expires_at", new Date().toISOString())
    .select("expires_at")
    .maybeSingle();
  if (nErr) return { ok: false, error: `No se pudo verificar: ${nErr.message}` };
  if (!used) return { ok: false, error: "El código de vinculación expiró o ya se usó. Vuelve a intentarlo." };

  // Verificar la firma ed25519 del mensaje EXACTO con la clave pública de la dirección
  const valid = await verifyLinkSignature({ userId: me.id, address, nonce, expiresAt: used.expires_at, signature });
  if (!valid) return { ok: false, error: "La firma no corresponde a esa wallet. ¿Firmaste con la cuenta correcta?" };

  // Una dirección no puede estar en dos cuentas (wallets.address UNIQUE); una wallet por usuario (user_id UNIQUE)
  const { data: other } = await admin.from("wallets").select("user_id").eq("address", address).maybeSingle();
  if (other && other.user_id !== me.id) return { ok: false, error: "Esta wallet ya está vinculada a otra cuenta de AgroSOL." };

  const { error: wErr } = await admin
    .from("wallets")
    .upsert({ user_id: me.id, address, verified_at: new Date().toISOString() }, { onConflict: "user_id" });
  if (wErr) {
    if (wErr.code === "23505") return { ok: false, error: "Esta wallet ya está vinculada a otra cuenta de AgroSOL." };
    return { ok: false, error: `No se pudo guardar la wallet: ${wErr.message}` };
  }

  refresh();
  return { ok: true, address };
}
