/**
 * Verificación de un pago (CLAUDE.md §"Reglas de Solana"). Función PURA sobre "hechos" ya extraídos
 * de la transacción (ver tx-facts.ts), para poder probar cada caso sin red.
 *   1. la tx existe y no tiene `err` (el RPC solo la devuelve con commitment confirmed/finalized)
 *   2. deltas de token: mint correcto, ATA de cada productor, monto EXACTO (y el comprador paga el total)
 *   3. el firmante es la wallet vinculada del comprador
 *   4. el memo coincide con AGROSOL:v1:<order_hash>
 *   5. la firma no se usó antes  → lo garantiza la DB (payments.tx_signature UNIQUE), no esta función
 */

export type TokenBalanceChange = {
  account: string; // dirección de la cuenta de token (ATA)
  mint: string;
  owner: string | null;
  pre: bigint; // unidades base
  post: bigint;
};

export type TxFacts = {
  err: unknown | null;
  signers: string[];
  memos: string[];
  tokenChanges: TokenBalanceChange[];
};

export type ExpectedPayment = {
  mint: string;
  buyerWallet: string;
  buyerAta: string;
  memo: string;
  totalBaseUnits: bigint;
  payees: { name: string; wallet: string; ata: string; amountBaseUnits: bigint }[];
};

export type VerifyResult = { ok: true } | { ok: false; reason: string };

const fmt = (base: bigint) => {
  const s = base.toString().padStart(7, "0");
  return `${s.slice(0, -6)}.${s.slice(-6).replace(/0+$/, "").padEnd(2, "0")} USDC`;
};

export function verifyPayment(tx: TxFacts, exp: ExpectedPayment): VerifyResult {
  // 1. sin error
  if (tx.err !== null && tx.err !== undefined) {
    return { ok: false, reason: `La transacción falló en la cadena (${JSON.stringify(tx.err)}).` };
  }

  // 3. firmante = wallet vinculada del comprador
  if (!tx.signers.includes(exp.buyerWallet)) {
    return {
      ok: false,
      reason: `La transacción no está firmada por tu wallet vinculada (${exp.buyerWallet.slice(0, 4)}…${exp.buyerWallet.slice(-4)}).`,
    };
  }

  // 4. memo exacto (debe existir exactamente uno igual)
  if (!tx.memos.includes(exp.memo)) {
    return {
      ok: false,
      reason: tx.memos.length
        ? `El memo no coincide con el hash del pedido (se encontró «${tx.memos[0].slice(0, 30)}…»).`
        : "La transacción no tiene el memo AGROSOL del pedido.",
    };
  }

  // 2. deltas de token
  const delta = (account: string, owner: string) => {
    const c = tx.tokenChanges.find((t) => t.account === account);
    if (!c) return { found: false as const };
    if (c.mint !== exp.mint) return { found: true as const, wrongMint: c.mint };
    if (c.owner !== null && c.owner !== owner) return { found: true as const, wrongOwner: c.owner };
    return { found: true as const, value: c.post - c.pre };
  };

  for (const p of exp.payees) {
    const d = delta(p.ata, p.wallet);
    if (!d.found) return { ok: false, reason: `No hubo transferencia de USDC a ${p.name}.` };
    if ("wrongMint" in d) return { ok: false, reason: `El pago a ${p.name} no es USDC Devnet (mint ${d.wrongMint}).` };
    if ("wrongOwner" in d) return { ok: false, reason: `La cuenta que recibió el pago de ${p.name} no es de su wallet vinculada.` };
    if (d.value !== p.amountBaseUnits) {
      return {
        ok: false,
        reason: `${p.name} recibió ${fmt(d.value ?? 0n)} y debía recibir ${fmt(p.amountBaseUnits)}.`,
      };
    }
  }

  const b = delta(exp.buyerAta, exp.buyerWallet);
  if (!b.found || !("value" in b) || b.value !== -exp.totalBaseUnits) {
    return { ok: false, reason: `Tu cuenta USDC no pagó exactamente el total (${fmt(exp.totalBaseUnits)}).` };
  }

  return { ok: true };
}
