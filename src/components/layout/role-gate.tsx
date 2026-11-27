import type { ReactNode } from "react";
import { requireRole, type Role } from "@/lib/auth";

/**
 * Muestra `children` solo si el usuario tiene el rol pedido (verificado contra la tabla profiles).
 * Debe ir dentro de <Suspense>: con cacheComponents, leer la sesión fuera de un boundary es error de build.
 */
export async function RoleGate({ role, children }: { role: Role; children: ReactNode }) {
  await requireRole(role);
  return <>{children}</>;
}
