"use client";

import { useState, useTransition } from "react";
import { getBase58Decoder, getUtf8Encoder } from "@solana/kit";
import { useConnectedWallet, useSignMessage } from "@solana/kit-plugin-wallet/react";
import { useClient } from "@solana/react";
import { CircleCheck, Link2 } from "lucide-react";
import { shortAddress, WalletConnector } from "@/components/solana/wallet-connector";
import { Button } from "@/components/ui/button";
import type { SolanaClient } from "@/lib/solana/client";
import { linkWallet, requestWalletNonce } from "@/lib/wallet/actions";

/**
 * Vincular la wallet conectada a la cuenta: el servidor da un nonce, la wallet FIRMA UN MENSAJE
 * (no una transacción) y el servidor verifica la firma antes de guardar la dirección.
 * Va dentro de <ClientOnly> y <SolanaProvider>.
 */
export function WalletLink({ linkedAddress }: { linkedAddress: string | null }) {
  const client = useClient<SolanaClient>();
  const connected = useConnectedWallet(client);
  const signMessage = useSignMessage(client);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const current = connected?.account.address ?? null;
  const isLinked = current !== null && current === linkedAddress;

  function link() {
    if (!current) return;
    setError(null);
    setDone(null);
    startTransition(async () => {
      const n = await requestWalletNonce(current);
      if (!n.ok) return setError(n.error);
      let signature: string;
      try {
        const sig = await signMessage.dispatchAsync(getUtf8Encoder().encode(n.message));
        signature = getBase58Decoder().decode(sig);
      } catch (e) {
        return setError(
          `La wallet no firmó el mensaje${e instanceof Error ? `: ${e.message}` : ""}. Si la rechazaste, vuelve a intentarlo.`,
        );
      }
      const r = await linkWallet({ address: current, nonce: n.nonce, signature });
      if (!r.ok) return setError(r.error);
      setDone(r.address);
    });
  }

  return (
    <div className="space-y-4">
      <WalletConnector />
      {current ? (
        isLinked ? (
          <p className="flex items-center gap-2 text-sm text-primary" data-testid="wallet-is-linked">
            <CircleCheck className="size-4" aria-hidden />
            Esta es tu wallet vinculada.
          </p>
        ) : (
          <div className="space-y-2">
            <Button onClick={link} disabled={pending}>
              <Link2 aria-hidden />
              {pending
                ? "Firma el mensaje en tu wallet…"
                : linkedAddress
                  ? `Reemplazar ${shortAddress(linkedAddress)} por ${shortAddress(current)}`
                  : `Vincular ${shortAddress(current)} a mi cuenta`}
            </Button>
            <p className="text-xs text-muted-foreground">
              Tu wallet te pedirá firmar un mensaje de texto. No es un pago ni una transacción y no cuesta nada.
            </p>
          </div>
        )
      ) : null}
      {error ? (
        <p role="alert" className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </p>
      ) : null}
      {done ? (
        <p role="status" className="rounded-md bg-primary/10 p-3 text-sm text-primary">
          Wallet {shortAddress(done)} vinculada y verificada.
        </p>
      ) : null}
    </div>
  );
}
