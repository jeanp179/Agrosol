import { Suspense } from "react";
import { LoadingState } from "@/components/common/loading-state";
import { AppShell } from "@/components/layout/app-shell";
import { RoleGate } from "@/components/layout/role-gate";

/** Solo usuarios con rol "buyer". Proxy redirige rápido; RoleGate verifica contra la DB. */
export default function Layout({ children }: LayoutProps<"/comprador">) {
  return (
    <AppShell role="buyer">
      <Suspense fallback={<LoadingState />}>
        <RoleGate role="buyer">{children}</RoleGate>
      </Suspense>
    </AppShell>
  );
}
