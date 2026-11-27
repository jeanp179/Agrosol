import { CircleCheck, CircleAlert } from "lucide-react";
import { ClientOnly } from "@/components/common/client-only";
import { PageHeader } from "@/components/common/page-header";
import { SolanaProvider } from "@/components/solana/solana-provider";
import { WalletLink } from "@/components/solana/wallet-link";
import { WalletPlaceholder } from "@/components/solana/wallet-placeholder";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { explorerAddressUrl } from "@/lib/solana/config";

const dateTime = new Intl.DateTimeFormat("es-EC", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Guayaquil" });

/** Pantalla "Mi wallet" (comprador y productor). La página verifica el rol antes de renderizar esto. */
export function WalletSettings({
  role,
  linked,
}: {
  role: "buyer" | "producer";
  linked: { address: string; verifiedAt: string } | null;
}) {
  const intro =
    role === "buyer"
      ? "Con esta wallet pagarás tus pedidos en USDC (Devnet). Debe ser la misma con la que firmes el pago."
      : "En esta wallet recibirás los pagos en USDC (Devnet). Sin wallet vinculada, el comprador no puede pagarte.";
  return (
    <>
      <PageHeader title="Mi wallet" description={intro} />
      <div className="grid max-w-2xl gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              {linked ? (
                <CircleCheck className="size-5 text-primary" aria-hidden />
              ) : (
                <CircleAlert className="size-5 text-earth" aria-hidden />
              )}
              Wallet vinculada
            </CardTitle>
            <CardDescription>
              {linked ? `Verificada el ${dateTime.format(new Date(linked.verifiedAt))}` : "Todavía no vinculas ninguna wallet."}
            </CardDescription>
          </CardHeader>
          {linked ? (
            <CardContent>
              <a
                href={explorerAddressUrl(linked.address)}
                target="_blank"
                rel="noreferrer"
                className="font-mono text-sm break-all text-primary underline-offset-4 hover:underline"
                data-testid="linked-address"
              >
                {linked.address}
              </a>
            </CardContent>
          ) : null}
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{linked ? "Cambiar de wallet" : "Vincular wallet"}</CardTitle>
            <CardDescription>
              En Phantom, elige primero la cuenta correcta (arriba, en el selector de cuentas) y asegúrate de estar en
              Devnet. Luego conéctala aquí y firma el mensaje.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <SolanaProvider>
              <ClientOnly fallback={<WalletPlaceholder bare />}>
                <WalletLink linkedAddress={linked?.address ?? null} />
              </ClientOnly>
            </SolanaProvider>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
