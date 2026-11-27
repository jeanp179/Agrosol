"use client";

import { useEffect, useState } from "react";
import { address, isAddress, type Address } from "@solana/kit";
import { useConnect, useConnectedWallet, useDisconnect, useWallets, useWalletStatus } from "@solana/kit-plugin-wallet/react";
import { useClient } from "@solana/react";
import { getAddMemoInstruction } from "@solana-program/memo";
import {
  findAssociatedTokenPda,
  getCreateAssociatedTokenIdempotentInstruction,
  getTransferCheckedInstruction,
  TOKEN_PROGRAM_ADDRESS,
} from "@solana-program/token";
import { ExternalLink, RefreshCw, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { SolanaClient } from "@/lib/solana/client";
import { explorerAddressUrl, explorerTxUrl, USDC_DECIMALS, USDC_MINT } from "@/lib/solana/config";
import { formatUnits } from "@/lib/solana/format";

const SMOKE_AMOUNT = 10_000n; // 0.01 USDC en unidades base (6 decimales)
const SMOKE_MEMO = "AGROSOL:v1:test";

type Balances = { lamports: bigint; usdc: bigint; usdcAccountExists: boolean };

async function usdcAta(owner: Address) {
  const [ata] = await findAssociatedTokenPda({ owner, mint: USDC_MINT, tokenProgram: TOKEN_PROGRAM_ADDRESS });
  return ata;
}

async function loadBalances(client: SolanaClient, who: Address): Promise<Balances> {
  const ata = await usdcAta(who);
  const [{ value: lamports }, { value: ataInfo }] = await Promise.all([
    client.rpc.getBalance(who).send(),
    client.rpc.getAccountInfo(ata, { encoding: "base64" }).send(),
  ]);
  let usdc = 0n;
  if (ataInfo) {
    const { value } = await client.rpc.getTokenAccountBalance(ata).send();
    usdc = BigInt(value.amount);
  }
  return { lamports, usdc, usdcAccountExists: ataInfo !== null };
}

function errorMessage(e: unknown) {
  return e instanceof Error ? e.message : String(e);
}

export function SmokeTest() {
  const client = useClient<SolanaClient>();
  const wallets = useWallets(client);
  const status = useWalletStatus(client);
  const connected = useConnectedWallet(client);
  const connect = useConnect(client);
  const disconnect = useDisconnect(client);

  const owner = connected ? address(connected.account.address) : null;

  const [balances, setBalances] = useState<Balances | null>(null);
  const [balanceError, setBalanceError] = useState<string | null>(null);
  const [recipient, setRecipient] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [signature, setSignature] = useState<string | null>(null);

  // Cambiar refreshKey vuelve a leer los saldos (botón "Actualizar" y después de enviar).
  const [refreshKey, setRefreshKey] = useState(0);
  const refreshBalances = () => setRefreshKey((k) => k + 1);

  useEffect(() => {
    if (!owner) return;
    let cancelled = false;
    loadBalances(client, owner).then(
      (b) => {
        if (cancelled) return;
        setBalances(b);
        setBalanceError(null);
      },
      (e: unknown) => {
        if (!cancelled) setBalanceError(errorMessage(e));
      },
    );
    return () => {
      cancelled = true;
    };
  }, [client, owner, refreshKey]);

  const recipientText = recipient.trim() || owner || "";
  const recipientValid = recipientText !== "" && isAddress(recipientText);
  const canSend =
    !!connected?.signer &&
    recipientValid &&
    !!balances &&
    balances.usdc >= SMOKE_AMOUNT &&
    balances.lamports > 0n &&
    !sending;

  async function send() {
    if (!connected?.signer || !recipientValid || !owner) return;
    const signer = connected.signer;
    const to = address(recipientText);
    setSending(true);
    setSendError(null);
    setSignature(null);
    try {
      const [sourceAta, destinationAta] = await Promise.all([usdcAta(signer.address), usdcAta(to)]);
      // UNA transacción: crear ATA del destinatario si falta (idempotente) + transferencia + memo
      const result = await client.sendTransaction([
        getCreateAssociatedTokenIdempotentInstruction({
          payer: signer,
          ata: destinationAta,
          owner: to,
          mint: USDC_MINT,
        }),
        getTransferCheckedInstruction({
          source: sourceAta,
          mint: USDC_MINT,
          destination: destinationAta,
          authority: signer,
          amount: SMOKE_AMOUNT,
          decimals: USDC_DECIMALS,
        }),
        getAddMemoInstruction({ memo: SMOKE_MEMO }),
      ]);
      setSignature(result.context.signature);
      refreshBalances();
    } catch (e) {
      setSendError(errorMessage(e));
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* 1. Conectar wallet */}
      <Card>
        <CardHeader>
          <CardTitle>1. Wallet (Devnet)</CardTitle>
          <CardDescription>
            Estado: <span className="font-mono">{status}</span>. Tu wallet debe estar en la red Devnet.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {connected ? (
            <div className="flex flex-wrap items-center gap-3">
              <a
                href={explorerAddressUrl(connected.account.address)}
                target="_blank"
                rel="noreferrer"
                className="font-mono text-sm break-all text-primary underline-offset-4 hover:underline"
              >
                {connected.account.address}
              </a>
              <Button variant="outline" size="sm" onClick={() => disconnect.dispatch()}>
                Desconectar
              </Button>
            </div>
          ) : wallets.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {status === "pending"
                ? "Buscando wallets…"
                : "No se detectó ninguna wallet compatible. Instala Phantom o Solflare, recarga la página y activa Devnet."}
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {wallets.map((w) => (
                <Button key={w.name} onClick={() => connect.dispatch(w)} disabled={connect.isRunning}>
                  <Wallet aria-hidden />
                  Conectar {w.name}
                </Button>
              ))}
            </div>
          )}
          {connect.isError ? (
            <p role="alert" className="text-sm text-destructive">
              No se pudo conectar: {errorMessage(connect.error)}
            </p>
          ) : null}
          {connected && !connected.signer ? (
            <p role="alert" className="text-sm text-destructive">Esta wallet es de solo lectura: no puede firmar.</p>
          ) : null}
        </CardContent>
      </Card>

      {/* 2. Saldos */}
      {owner ? (
        <Card>
          <CardHeader>
            <CardTitle>2. Saldos</CardTitle>
            <CardDescription>Leídos directamente de Devnet.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {balanceError ? (
              <p role="alert" className="text-sm text-destructive">Error al leer saldos: {balanceError}</p>
            ) : !balances ? (
              <p className="text-sm text-muted-foreground">Cargando saldos…</p>
            ) : (
              <dl className="grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-lg bg-muted p-3">
                  <dt className="text-muted-foreground">SOL (comisiones)</dt>
                  <dd className="font-mono text-lg">{formatUnits(balances.lamports, 9, 4)}</dd>
                </div>
                <div className="rounded-lg bg-muted p-3">
                  <dt className="text-muted-foreground">USDC Devnet</dt>
                  <dd className="font-mono text-lg">{formatUnits(balances.usdc, USDC_DECIMALS)}</dd>
                </div>
              </dl>
            )}
            {balances && balances.lamports === 0n ? (
              <p className="text-sm">
                Sin SOL para comisiones: pide SOL Devnet en{" "}
                <a className="text-primary underline" href="https://faucet.solana.com" target="_blank" rel="noreferrer">
                  faucet.solana.com
                </a>
                .
              </p>
            ) : null}
            {balances && balances.usdc < SMOKE_AMOUNT ? (
              <p className="text-sm">
                {balances.usdcAccountExists ? "USDC insuficiente" : "Aún no tienes cuenta USDC"}: pide USDC Devnet
                (red Solana) en{" "}
                <a className="text-primary underline" href="https://faucet.circle.com" target="_blank" rel="noreferrer">
                  faucet.circle.com
                </a>
                .
              </p>
            ) : null}
            <Button variant="outline" size="sm" onClick={refreshBalances}>
              <RefreshCw aria-hidden />
              Actualizar saldos
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {/* 3. Transacción real */}
      {owner ? (
        <Card>
          <CardHeader>
            <CardTitle>3. Enviar 0.01 USDC + memo</CardTitle>
            <CardDescription>
              Una sola transacción real en Devnet con el memo <code className="font-mono">{SMOKE_MEMO}</code>.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="recipient">Destinatario (dirección Solana)</Label>
              <Input
                id="recipient"
                placeholder={`Vacío = tu propia wallet (${owner.slice(0, 4)}…${owner.slice(-4)})`}
                value={recipient}
                onChange={(e) => setRecipient(e.target.value)}
                aria-invalid={recipient.trim() !== "" && !recipientValid}
                className="font-mono"
              />
              {recipient.trim() !== "" && !recipientValid ? (
                <p className="text-sm text-destructive">No es una dirección Solana válida.</p>
              ) : null}
            </div>
            <Button size="lg" onClick={() => void send()} disabled={!canSend}>
              {sending ? "Esperando firma y confirmación…" : "Enviar 0.01 USDC"}
            </Button>
            {sendError ? (
              <p role="alert" className="text-sm break-words text-destructive">
                La transacción falló: {sendError}
              </p>
            ) : null}
            {signature ? (
              <div className="space-y-2 rounded-lg border border-primary/30 bg-primary/5 p-3 text-sm">
                <p className="font-medium text-primary">Transacción confirmada en Devnet</p>
                <p className="font-mono break-all">{signature}</p>
                <a
                  href={explorerTxUrl(signature)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-primary underline-offset-4 hover:underline"
                >
                  Ver en Solana Explorer (devnet)
                  <ExternalLink className="size-3.5" aria-hidden />
                </a>
              </div>
            ) : null}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
