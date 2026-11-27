"use client";

import type { ReactNode } from "react";
import { useIsClient } from "@/hooks/use-is-client";

/**
 * Renderiza `children` SOLO en el navegador. Servidor e hidratación muestran `fallback`,
 * que debe ser estable (mismo HTML siempre, sin depender de nada del navegador).
 *
 * Usar para todo lo que depende de la wallet (extensiones del navegador, localStorage):
 * estado de conexión, lista de wallets, dirección, saldos y el futuro WalletButton de la app.
 */
export function ClientOnly({ children, fallback }: { children: ReactNode; fallback: ReactNode }) {
  return useIsClient() ? children : fallback;
}
