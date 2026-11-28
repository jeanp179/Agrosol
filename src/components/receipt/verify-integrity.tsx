"use client";

import { useState } from "react";
import { createSolanaRpc, signature as toSignature } from "@solana/kit";
import { Circle, CircleCheck, CircleX, Loader, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { computeOrderHash, memoFor } from "@/lib/orders/hash";
import { extractTxFacts, type RpcTxBase64 } from "@/lib/payments/tx-facts";
import { RPC_URL } from "@/lib/solana/config";

type Check = { label: string; ok: boolean; detail: string };

// Mismas etiquetas para la lista de comprobaciones pendientes y para el resultado.
const LABEL_HASH = "Hash recalculado en tu navegador = hash del pedido";
const LABEL_CONFIRMED = "Transacción confirmada y sin errores en Devnet";
const LABEL_MEMO = "Memo en la cadena = AGROSOL:v1:<hash recalculado>";

/**
 * "Verificar integridad", 100 % en el navegador (no confía en el servidor):
 *  1. recalcula SHA-256(JSON canónico + sal) y lo compara con el hash guardado;
 *  2. si hay pago, lee la transacción DIRECTO de Solana Devnet y compara su memo con ese hash.
 */
export function VerifyIntegrity({ payload, salt, orderHash, signature }: { payload: string; salt: string; orderHash: string; signature: string | null }) {
  const [checks, setChecks] = useState<Check[] | null>(null);
  const [running, setRunning] = useState(false);

  async function run() {
    setRunning(true);
    const out: Check[] = [];
    const recomputed = await computeOrderHash(payload, salt);
    out.push({
      label: LABEL_HASH,
      ok: recomputed === orderHash,
      detail: recomputed,
    });
    if (signature) {
      try {
        const rpcTx = await createSolanaRpc(RPC_URL)
          .getTransaction(toSignature(signature), { encoding: "base64", maxSupportedTransactionVersion: 1, commitment: "confirmed" })
          .send();
        if (!rpcTx) {
          out.push({ label: "Transacción encontrada en Solana Devnet", ok: false, detail: "No aparece (¿aún no confirma?)" });
        } else {
          const facts = extractTxFacts(rpcTx as unknown as RpcTxBase64);
          out.push({ label: LABEL_CONFIRMED, ok: facts.err === null, detail: `slot ${rpcTx.slot}` });
          const expected = memoFor(recomputed);
          out.push({
            label: LABEL_MEMO,
            ok: facts.memos.includes(expected),
            detail: facts.memos[0] ?? "sin memo",
          });
        }
      } catch (e) {
        out.push({ label: "Consulta a Solana Devnet", ok: false, detail: e instanceof Error ? e.message : String(e) });
      }
    }
    setChecks(out);
    setRunning(false);
  }

  const allOk = checks?.every((c) => c.ok);
  // Antes de ejecutar: lista de lo que se va a comprobar, con iconos neutros (sin ✓ todavía).
  const pendingLabels = signature ? [LABEL_HASH, LABEL_CONFIRMED, LABEL_MEMO] : [LABEL_HASH];
  return (
    <div className="space-y-3">
      {!checks ? (
        <ul className="space-y-1.5 rounded-lg border border-dashed p-3 text-sm text-muted-foreground" aria-label="Comprobaciones pendientes">
          {pendingLabels.map((label) => (
            <li key={label} className="flex gap-2">
              <Circle className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span>{label}</span>
            </li>
          ))}
        </ul>
      ) : null}
      <Button variant="outline" size="lg" className="w-full sm:w-auto" onClick={() => void run()} disabled={running}>
        {running ? <Loader className="animate-spin" aria-hidden /> : <ShieldCheck aria-hidden />}
        {running ? "Verificando…" : "Verificar integridad"}
      </Button>
      {checks ? (
        <div className="space-y-2" data-testid="integrity-result" data-ok={allOk ? "true" : "false"}>
          <p className={allOk ? "font-medium text-primary" : "font-medium text-destructive"}>
            {allOk ? "Íntegro: el pedido no fue alterado y coincide con la cadena." : "No coincide: el contenido o el pago no corresponden."}
          </p>
          <ul className="space-y-1 text-sm">
            {checks.map((c) => (
              <li key={c.label} className="flex gap-2">
                {c.ok ? (
                  <CircleCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-label="correcto" />
                ) : (
                  <CircleX className="mt-0.5 size-4 shrink-0 text-destructive" aria-label="incorrecto" />
                )}
                <span>
                  {c.label}
                  <span className="block font-mono text-xs break-all text-muted-foreground">{c.detail}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
