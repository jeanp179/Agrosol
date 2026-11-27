import { address, devnet } from "@solana/kit";

/**
 * Configuración de Solana Devnet. Todas las constantes salen de aquí (no repetir en componentes).
 * USDC Devnet (Circle): verificado on-chain el 2026-11-27 → programa Token clásico, 6 decimales.
 */
export const SOLANA_CHAIN = "solana:devnet" as const;
export const EXPLORER_CLUSTER = "devnet";

export const RPC_URL = devnet(process.env.NEXT_PUBLIC_SOLANA_RPC_URL ?? "https://api.devnet.solana.com");
export const RPC_SUBSCRIPTIONS_URL = devnet(
  process.env.NEXT_PUBLIC_SOLANA_WS_URL ?? "wss://api.devnet.solana.com",
);

export const USDC_MINT = address(
  process.env.NEXT_PUBLIC_USDC_MINT ?? "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU",
);
export const USDC_DECIMALS = 6;

export function explorerTxUrl(signature: string) {
  return `https://explorer.solana.com/tx/${signature}?cluster=${EXPLORER_CLUSTER}`;
}

export function explorerAddressUrl(addr: string) {
  return `https://explorer.solana.com/address/${addr}?cluster=${EXPLORER_CLUSTER}`;
}
