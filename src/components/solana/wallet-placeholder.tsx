import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

/** Placeholder estable (idéntico en servidor y cliente) mientras se detectan las wallets. */
export function WalletPlaceholder() {
  return (
    <Card aria-busy="true">
      <CardHeader>
        <CardTitle>1. Wallet (Devnet)</CardTitle>
        <CardDescription>Detectando wallets del navegador…</CardDescription>
      </CardHeader>
      <CardContent>
        <Skeleton className="h-9 w-48" />
      </CardContent>
    </Card>
  );
}
