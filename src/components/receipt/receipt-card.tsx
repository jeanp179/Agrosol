import { ExternalLink, FileCheck } from "lucide-react";
import { VerifyIntegrity } from "@/components/receipt/verify-integrity";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { ReceiptData } from "@/lib/data/orders";
import { endSentence, formatDateTime } from "@/lib/format";
import { memoFor } from "@/lib/orders/hash";
import { explorerTxUrl } from "@/lib/solana/config";

/**
 * Comprobante (comprador y productor): hash del pedido, JSON canónico + sal para recalcularlo,
 * firma de la transacción y enlace al explorador (cluster=devnet). Intentos rechazados con su motivo.
 */
export function ReceiptCard({ receipt }: { receipt: ReceiptData }) {
  if (!receipt.orderHash || !receipt.hashPayload) return null;
  const verified = receipt.payments.find((p) => p.status === "verified") ?? null;
  const failed = receipt.payments.filter((p) => p.status === "failed");

  return (
    <Card data-testid="receipt" className={verified ? "border-2 border-primary/40 shadow-md" : undefined}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <FileCheck className="size-5 text-primary" aria-hidden />
          Comprobante {verified ? "de pago" : "del pedido"}
        </CardTitle>
        <CardDescription>
          {verified
            ? endSentence(
                `Pago verificado por el servidor en Solana Devnet${verified.verifiedAt ? ` el ${formatDateTime(verified.verifiedAt)}` : ""}`,
              )
            : "El hash del pedido ya está fijado; el pago lo grabará en la cadena dentro del memo."}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        <dl className="space-y-4 rounded-xl bg-muted/50 p-4">
          <div>
            <dt className="text-muted-foreground">Hash del pedido (SHA-256)</dt>
            <dd className="font-mono text-xs break-all" data-testid="order-hash">
              {receipt.orderHash}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Memo en la cadena</dt>
            <dd className="font-mono text-xs break-all">{memoFor(receipt.orderHash)}</dd>
          </div>
          {verified ? (
            <div>
              <dt className="text-muted-foreground">Firma de la transacción</dt>
              <dd className="space-y-1">
                <span className="block font-mono text-xs break-all" data-testid="tx-signature">
                  {verified.signature}
                </span>
                <a
                  href={explorerTxUrl(verified.signature)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-md border border-primary/30 bg-background px-3 py-1.5 font-medium text-primary transition-colors hover:bg-primary/5"
                >
                  Ver en Solana Explorer (devnet) <ExternalLink className="size-3.5" aria-hidden />
                </a>
              </dd>
            </div>
          ) : null}
        </dl>

        <details className="rounded-lg border p-3">
          <summary className="cursor-pointer font-medium">Datos para recalcular el hash</summary>
          <p className="mt-2 text-xs text-muted-foreground">
            hash = SHA-256( JSON canónico + sal ). Solo ids y montos: sin datos personales.
          </p>
          <p className="mt-2 text-xs text-muted-foreground">JSON canónico</p>
          <pre className="overflow-x-auto rounded bg-muted p-2 text-xs" data-testid="hash-payload">
            {receipt.hashPayload}
          </pre>
          <p className="mt-2 text-xs text-muted-foreground">Sal</p>
          <pre className="overflow-x-auto rounded bg-muted p-2 text-xs">{receipt.hashSalt}</pre>
        </details>

        <VerifyIntegrity
          payload={receipt.hashPayload}
          salt={receipt.hashSalt}
          orderHash={receipt.orderHash}
          signature={verified?.signature ?? null}
        />

        {failed.length ? (
          <div className="space-y-1 rounded-lg bg-destructive/5 p-3" data-testid="failed-payments">
            <p className="font-medium text-destructive">Intentos de pago rechazados por el servidor</p>
            {failed.map((f) => (
              <p key={f.signature} className="text-xs">
                <span className="font-mono">{f.signature.slice(0, 12)}…</span> — {f.failureReason}
              </p>
            ))}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
