/**
 * Combinación de ofertas (docs/DESIGN.md §5): greedy por MENOR PRECIO.
 * Desempates: cosecha más fresca primero, luego id (orden estable y reproducible).
 * Función pura: la usa el cliente para proponer; la RPC create_order revalida todo en la DB.
 * Cantidades en milésimas (bigint) y precios en centavos (bigint): sin floats.
 */

export type Offer = {
  listingId: string;
  priceCents: bigint;
  freeMilli: bigint; // qty_available - qty_reserved
  harvestDate: string; // YYYY-MM-DD
};

export type Part = { listingId: string; qtyMilli: bigint };

export type Combination = {
  parts: Part[];
  coveredMilli: bigint;
  missingMilli: bigint; // > 0 si no alcanza el stock total
};

export function sortOffers<T extends Offer>(offers: readonly T[]): T[] {
  return [...offers].sort((a, b) => {
    if (a.priceCents !== b.priceCents) return a.priceCents < b.priceCents ? -1 : 1;
    if (a.harvestDate !== b.harvestDate) return a.harvestDate > b.harvestDate ? -1 : 1; // más fresca primero
    return a.listingId < b.listingId ? -1 : a.listingId > b.listingId ? 1 : 0;
  });
}

export function combineOffers(offers: readonly Offer[], requestedMilli: bigint): Combination {
  if (requestedMilli <= 0n) return { parts: [], coveredMilli: 0n, missingMilli: 0n };
  let remaining = requestedMilli;
  const parts: Part[] = [];
  for (const offer of sortOffers(offers)) {
    if (remaining === 0n) break;
    if (offer.freeMilli <= 0n) continue;
    const take = offer.freeMilli < remaining ? offer.freeMilli : remaining;
    parts.push({ listingId: offer.listingId, qtyMilli: take });
    remaining -= take;
  }
  return { parts, coveredMilli: requestedMilli - remaining, missingMilli: remaining };
}
