import { createClient } from "@solana/kit";
import { solanaRpc } from "@solana/kit-plugin-rpc";
import { walletSigner } from "@solana/kit-plugin-wallet";
import { RPC_SUBSCRIPTIONS_URL, RPC_URL, SOLANA_CHAIN } from "@/lib/solana/config";

/**
 * Cliente Kit único de la app (patrón de la plantilla oficial Next.js de Solana).
 * - walletSigner: la wallet conectada es quien paga comisiones y firma (debe ir antes de solanaRpc).
 * - solanaRpc: rpc, rpcSubscriptions y sendTransaction (planifica, firma con la wallet y envía).
 * Se crea a nivel de módulo porque <ClientProvider> exige una referencia estable.
 * En el servidor el estado de la wallet queda en "pending" (no hay wallets ahí).
 */
export const solanaClient = createClient()
  .use(walletSigner({ chain: SOLANA_CHAIN }))
  .use(solanaRpc({ rpcUrl: RPC_URL, rpcSubscriptionsUrl: RPC_SUBSCRIPTIONS_URL }));

export type SolanaClient = typeof solanaClient;
