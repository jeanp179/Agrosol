import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

/** Placeholder estable (idéntico en servidor y cliente) mientras se detectan las wallets. */
export function WalletPlaceholder({ title = "1. Wallet (Devnet)", bare = false }: { title?: string; bare?: boolean }) {
  if (bare) {
    return (
      <div aria-busy="true" className="space-y-2">
        <p className="text-sm text-muted-foreground">Detectando wallets del navegador…</p>
        <Skeleton className="h-9 w-48" />
      </div>
    );
  }
  return (
    <Card aria-busy="true">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>Detectando wallets del navegador…</CardDescription>
      </CardHeader>
      <CardContent>
        <Skeleton className="h-9 w-48" />
      </CardContent>
    </Card>
  );
}
