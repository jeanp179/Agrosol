"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { address, type Address } from "@solana/kit";
import { useConnectedWallet } from "@solana/kit-plugin-wallet/react";
import { useClient } from "@solana/react";
import { getAddMemoInstruction } from "@solana-program/memo";
import {
  findAssociatedTokenPda,
  getCreateAssociatedTokenIdempotentInstruction,
  getTransferCheckedInstruction,
  TOKEN_PROGRAM_ADDRESS,
} from "@solana-program/token";
import { CircleCheck, ExternalLink, Loader, ShieldCheck } from "lucide-react";
import { preparePayment, type ClientPaymentPlan } from "@/app/comprador/pedidos/[id]/actions";
import { shortAddress, WalletConnector } from "@/components/solana/wallet-connector";
import { Button } from "@/components/ui/button";
import type { SolanaClient } from "@/lib/solana/client";
import { explorerTxUrl } from "@/lib/solana/config";
import { formatUnits } from "@/lib/solana/format";

type Step = "idle" | "preparing" | "signing" | "verifying" | "done" | "error";

const STEP_TEXT: Record<Step, string> = {
  idle: "",
  preparing: "Preparando el pago en el servidor…",
  signing: "Revisa y firma la transacción en tu wallet…",
  verifying: "Transacción enviada. El servidor la está verificando en Solana Devnet…",
  done: "¡Pago verificado!",
  error: "",
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Pide al servidor que verifique; reintenta mientras la tx no aparezca confirmada (202). */
async function verifyOnServer(orderId: string, signature: string) {
  for (let attempt = 0; attempt < 20; attempt++) {
    const res = await fetch("/api/payments/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderId, signature }),
    });
    const body = (await res.json().catch(() => ({}))) as { status?: string; reason?: string };
    if (res.status === 200 && body.status === "verified") return { ok: true as const };
    if (res.status === 202 || res.status === 502) {
      await sleep(2000);
      continue;
    }
    return { ok: false as const, reason: body.reason ?? `Error ${res.status}` };
  }
  return { ok: false as const, reason: "La transacción tarda en confirmarse. Usa «Reintentar verificación» en un momento." };
}

/**
 * Pago del pedido: UNA transacción con, por cada productor aceptado,
 * crear su cuenta USDC (idempotente) + transferir su monto exacto; y al final el memo AGROSOL:v1:<hash>.
 * El navegador NO marca nada como pagado: solo el servidor, tras verificar on-chain.
 * Va dentro de <ClientOnly> y <SolanaProvider>.
 */
export function PayPanel({
  orderId,
  totalText,
  pendingSignature,
}: {
  orderId: string;
  totalText: string;
  pendingSignature: string | null; // un intento "submitted" que quedó sin verificar
}) {
  const client = useClient<SolanaClient>();
  const connected = useConnectedWallet(client);
  const router = useRouter();
  const [step, setStep] = useState<Step>("idle");
  const [error, setError] = useState<string | null>(null);
  const [plan, setPlan] = useState<ClientPaymentPlan | null>(null);
  const [signature, setSignature] = useState<string | null>(pendingSignature);
  const busy = step === "preparing" || step === "signing" || step === "verifying";

  async function checkBalances(owner: Address, p: ClientPaymentPlan) {
    const [ata] = await findAssociatedTokenPda({ owner, mint: address(p.mint), tokenProgram: TOKEN_PROGRAM_ADDRESS });
    const [{ value: lamports }, { value: info }] = await Promise.all([
      client.rpc.getBalance(owner).send(),
      client.rpc.getAccountInfo(ata, { encoding: "base64" }).send(),
    ]);
    const usdc = info ? BigInt((await client.rpc.getTokenAccountBalance(ata).send()).value.amount) : 0n;
    if (lamports === 0n) return "Tu wallet no tiene SOL de Devnet para la comisión. Pide en faucet.solana.com.";
    if (usdc < BigInt(p.totalBaseUnits)) {
      return `Saldo insuficiente: tienes ${formatUnits(usdc, p.decimals)} USDC y el pedido cuesta ${formatUnits(BigInt(p.totalBaseUnits), p.decimals)} USDC. Pide USDC Devnet en faucet.circle.com.`;
    }
    return null;
  }

  async function verify(sig: string) {
    setStep("verifying");
    const v = await verifyOnServer(orderId, sig);
    if (!v.ok) {
      setStep("error");
      setError(`El servidor rechazó el pago: ${v.reason}`);
      router.refresh();
      return;
    }
    setStep("done");
    router.refresh(); // el estado "Pagado" viene de la DB, no del navegador
  }

  async function pay() {
    setError(null);
    setStep("preparing");
    const prep = await preparePayment(orderId);
    if (!prep.ok) {
      setStep("error");
      return setError(prep.error);
    }
    const p = prep.plan;
    setPlan(p);

    const signer = connected?.signer;
    if (!connected || !signer) {
      setStep("error");
      return setError("Conecta tu wallet para pagar.");
    }
    if (connected.account.address !== p.buyerWallet) {
      setStep("error");
      return setError(
        `La wallet conectada (${shortAddress(connected.account.address)}) no es tu wallet vinculada (${shortAddress(p.buyerWallet)}). Cambia de cuenta en Phantom o vincula esta en «Wallet».`,
      );
    }
    try {
      const balanceProblem = await checkBalances(signer.address, p);
      if (balanceProblem) {
        setStep("error");
        return setError(balanceProblem);
      }

      const mint = address(p.mint);
      const [source] = await findAssociatedTokenPda({ owner: signer.address, mint, tokenProgram: TOKEN_PROGRAM_ADDRESS });
      const instructions = [];
      for (const payee of p.payees) {
        const owner = address(payee.wallet);
        const [destination] = await findAssociatedTokenPda({ owner, mint, tokenProgram: TOKEN_PROGRAM_ADDRESS });
        instructions.push(
          getCreateAssociatedTokenIdempotentInstruction({ payer: signer, ata: destination, owner, mint }),
          getTransferCheckedInstruction({
            source,
            mint,
            destination,
            authority: signer,
            amount: BigInt(payee.amountBaseUnits),
            decimals: p.decimals,
          }),
        );
      }
      instructions.push(getAddMemoInstruction({ memo: p.memo }));

      setStep("signing");
      const result = await client.sendTransaction(instructions); // UNA sola transacción atómica
      const sig = result.context.signature;
      setSignature(sig);
      await verify(sig);
    } catch (e) {
      setStep("error");
      setError(`No se envió el pago: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  return (
    <div className="space-y-4">
      <WalletConnector />
      {plan ? (
        <div className="rounded-lg border bg-muted/50 p-3 text-sm" data-testid="pay-plan">
          <p className="mb-1 font-medium">Una transacción pagará a:</p>
          <ul className="space-y-0.5">
            {plan.payees.map((p) => (
              <li key={p.wallet} className="flex justify-between gap-2">
                <span>
                  {p.name} <span className="font-mono text-xs text-muted-foreground">({shortAddress(p.wallet)})</span>
                </span>
                <span>{formatUnits(BigInt(p.amountBaseUnits), plan.decimals)} USDC</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 font-mono text-xs break-all text-muted-foreground">Memo: {plan.memo}</p>
        </div>
      ) : null}

      {step !== "done" ? (
        <Button size="lg" className="h-12 w-full text-base shadow-md hover:shadow-lg" onClick={() => void pay()} disabled={busy || !connected}>
          {busy ? <Loader className="animate-spin motion-reduce:animate-none" aria-hidden /> : <ShieldCheck aria-hidden />}
          {busy ? STEP_TEXT[step] : `Pagar ${totalText} con USDC (Devnet)`}
        </Button>
      ) : null}
      {!connected ? <p className="text-xs text-muted-foreground">Conecta la wallet que vinculaste para habilitar el pago.</p> : null}

      {signature && step !== "done" && !busy ? (
        <Button variant="outline" onClick={() => void verify(signature)}>
          Reintentar verificación de {signature.slice(0, 8)}…
        </Button>
      ) : null}
      {signature ? (
        <a
          href={explorerTxUrl(signature)}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 text-sm text-primary underline-offset-4 hover:underline"
        >
          Ver transacción en Solana Explorer (devnet) <ExternalLink className="size-3.5" aria-hidden />
        </a>
      ) : null}
      {step === "done" ? (
        <p role="status" className="enter flex items-center gap-2 rounded-md bg-primary/10 p-3 text-sm text-primary">
          <CircleCheck className="size-4" aria-hidden />
          Pago verificado por el servidor en Solana Devnet.
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="rounded-md bg-destructive/10 p-3 text-sm text-destructive" data-testid="pay-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}
