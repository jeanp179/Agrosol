import { Suspense } from "react";
import { LoadingState } from "@/components/common/loading-state";
import { AppShell } from "@/components/layout/app-shell";
import { RoleGate } from "@/components/layout/role-gate";

/** Solo usuarios con rol "producer". Proxy redirige rápido; RoleGate verifica contra la DB. */
export default function Layout({ children }: LayoutProps<"/productor">) {
  return (
    <AppShell role="producer">
      <Suspense fallback={<LoadingState />}>
        <RoleGate role="producer">{children}</RoleGate>
      </Suspense>
    </AppShell>
  );
}
