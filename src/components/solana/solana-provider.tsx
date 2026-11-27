"use client";

import type { ReactNode } from "react";
import { ClientProvider } from "@solana/react";
import { solanaClient } from "@/lib/solana/client";

/** Envuelve solo las pantallas que usan Solana (no toda la app). */
export function SolanaProvider({ children }: { children: ReactNode }) {
  return <ClientProvider client={solanaClient}>{children}</ClientProvider>;
}
