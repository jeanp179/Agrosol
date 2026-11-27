import { decodeTransactionFromRpcResponse, getUtf8Decoder, walkInstructions, type Address } from "@solana/kit";
import { LEGACY_MEMO_PROGRAM_ADDRESS_V3, MEMO_PROGRAM_ADDRESS } from "@solana-program/memo";
import type { TokenBalanceChange, TxFacts } from "./verify";

/** Ambos son el programa Memo oficial en Devnet (verificado on-chain); @solana-program/memo usa el nuevo. */
const MEMO_PROGRAMS = new Set<string>([MEMO_PROGRAM_ADDRESS, LEGACY_MEMO_PROGRAM_ADDRESS_V3]);

type TokenBalance = { accountIndex: number; mint: string; owner?: string; uiTokenAmount: { amount: string } };

/** Respuesta de getTransaction(…, { encoding: "base64", maxSupportedTransactionVersion: 0 }). */
export type RpcTxBase64 = Parameters<typeof decodeTransactionFromRpcResponse>[0] & {
  meta: {
    err: unknown | null;
    preTokenBalances?: readonly TokenBalance[] | null;
    postTokenBalances?: readonly TokenBalance[] | null;
  } | null;
};

/**
 * Convierte la respuesta del RPC en hechos simples para verifyPayment:
 * firmantes, memos (instrucciones del programa Memo, externas e internas) y cambios de saldo de token.
 * Usa el decodificador oficial de Kit (decodeTransactionFromRpcResponse + walkInstructions).
 */
export function extractTxFacts(rpcTx: RpcTxBase64): TxFacts {
  const { compiledMessage, loadedAddresses } = decodeTransactionFromRpcResponse(rpcTx);
  const meta = rpcTx.meta;

  const statics = compiledMessage.staticAccounts as readonly Address[];
  const signers = statics.slice(0, compiledMessage.header.numSignerAccounts).map(String);

  // Orden de cuentas que usan los índices de token balances: estáticas, luego cargadas (writable, readonly)
  const allAccounts: string[] = [
    ...statics.map(String),
    ...(loadedAddresses?.writable ?? []).map(String),
    ...(loadedAddresses?.readonly ?? []).map(String),
  ];

  const utf8 = getUtf8Decoder();
  const memos: string[] = [];
  for (const ix of walkInstructions({ compiledMessage, loadedAddresses, meta: meta as never })) {
    if (MEMO_PROGRAMS.has(ix.programAddress) && ix.data) memos.push(utf8.decode(ix.data));
  }

  const changes = new Map<number, TokenBalanceChange>();
  const touch = (b: TokenBalance, kind: "pre" | "post") => {
    const prev = changes.get(b.accountIndex) ?? {
      account: allAccounts[b.accountIndex] ?? `#${b.accountIndex}`,
      mint: b.mint,
      owner: b.owner ?? null,
      pre: 0n,
      post: 0n,
    };
    prev[kind] = BigInt(b.uiTokenAmount.amount);
    changes.set(b.accountIndex, prev);
  };
  for (const b of meta?.preTokenBalances ?? []) touch(b, "pre");
  for (const b of meta?.postTokenBalances ?? []) touch(b, "post");

  return { err: meta?.err ?? null, signers, memos, tokenChanges: [...changes.values()] };
}
