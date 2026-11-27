"use client";

import { useConnect, useConnectedWallet, useDisconnect, useWallets, useWalletStatus } from "@solana/kit-plugin-wallet/react";
import { useClient } from "@solana/react";
import { Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { SolanaClient } from "@/lib/solana/client";
import { explorerAddressUrl } from "@/lib/solana/config";

export const shortAddress = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;

/**
 * Conectar / desconectar una wallet del navegador (Wallet Standard: Phantom, Solflare…).
 * SIEMPRE dentro de <ClientOnly> (las wallets solo existen en el navegador) y de <SolanaProvider>.
 */
export function WalletConnector() {
  const client = useClient<SolanaClient>();
  const wallets = useWallets(client);
  const status = useWalletStatus(client);
  const connected = useConnectedWallet(client);
  const connect = useConnect(client);
  const disconnect = useDisconnect(client);

  if (connected) {
    return (
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-muted-foreground">Conectada:</span>
        <a
          href={explorerAddressUrl(connected.account.address)}
          target="_blank"
          rel="noreferrer"
          className="font-mono text-primary underline-offset-4 hover:underline"
          data-testid="connected-address"
        >
          {shortAddress(connected.account.address)}
        </a>
        <span className="text-muted-foreground">({connected.wallet.name})</span>
        <Button variant="ghost" size="sm" onClick={() => disconnect.dispatch()}>
          Desconectar
        </Button>
      </div>
    );
  }

  if (wallets.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        {status === "pending" || status === "reconnecting"
          ? "Buscando wallets…"
          : "No se detectó ninguna wallet. Instala Phantom (o Solflare), actívala en Devnet y recarga la página. En ventanas de incógnito las extensiones suelen estar desactivadas."}
      </p>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {wallets.map((w) => (
          <Button key={w.name} variant="outline" onClick={() => connect.dispatch(w)} disabled={connect.isRunning}>
            <Wallet aria-hidden />
            Conectar {w.name}
          </Button>
        ))}
      </div>
      {connect.isError ? (
        <p role="alert" className="text-sm text-destructive">
          No se pudo conectar: {connect.error instanceof Error ? connect.error.message : String(connect.error)}
        </p>
      ) : null}
    </div>
  );
}
