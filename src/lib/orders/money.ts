/**
 * Aritmética de dinero y cantidades SIN floats (CLAUDE.md): todo en enteros bigint.
 * - Dinero en centavos de USD (2 decimales, como numeric(12,2) en la DB).
 * - Cantidades en milésimas (3 decimales, como numeric(12,3) en la DB).
 * - USDC on-chain en unidades base (6 decimales).
 * Debe dar EXACTAMENTE lo mismo que Postgres en create_order: round(cantidad * precio, 2).
 */

export const PRICE_SCALE = 2; // centavos
export const QTY_SCALE = 3; // milésimas
export const USDC_DECIMALS = 6;

/** "0.55" → 55n (scale 2). Acepta solo texto ya normalizado con punto (ver validation/decimal.ts). */
export function parseDecimal(text: string, scale: number): bigint {
  const m = /^(\d+)(?:\.(\d+))?$/.exec(text.trim());
  if (!m) throw new Error(`Decimal inválido: "${text}"`);
  const [, int, frac = ""] = m;
  if (frac.length > scale) {
    // Aceptar ceros sobrantes ("20.000" con scale 2 no aplica; "0.550" → ok si son ceros)
    if (/[^0]/.test(frac.slice(scale))) throw new Error(`Demasiados decimales: "${text}" (máx. ${scale})`);
  }
  return BigInt(int) * 10n ** BigInt(scale) + BigInt((frac.slice(0, scale) || "0").padEnd(scale, "0"));
}

/** Entero escalado → texto decimal sin ceros sobrantes: (12500n, 3) → "12.5". */
export function formatScaled(value: bigint, scale: number, minFraction = 0): string {
  const neg = value < 0n;
  const abs = neg ? -value : value;
  const base = 10n ** BigInt(scale);
  let frac = (abs % base).toString().padStart(scale, "0").replace(/0+$/, "");
  if (frac.length < minFraction) frac = frac.padEnd(minFraction, "0");
  return `${neg ? "-" : ""}${abs / base}${frac ? `.${frac}` : ""}`;
}

/** Subtotal de una línea en centavos = round(precio × cantidad, 2), redondeo half-up (igual que Postgres para positivos). */
export function lineTotalCents(priceCents: bigint, qtyMilli: bigint): bigint {
  if (priceCents < 0n || qtyMilli < 0n) throw new Error("Valores negativos no permitidos");
  return (priceCents * qtyMilli + 500n) / 1000n;
}

/** Centavos de USD → unidades base de USDC (6 decimales): 1 centavo = 10 000 unidades. */
export function centsToUsdcBaseUnits(cents: bigint): bigint {
  return cents * 10n ** BigInt(USDC_DECIMALS - PRICE_SCALE);
}

/** Centavos → "29.60" (siempre 2 decimales; para mostrar con formatUSD). */
export const centsToText = (cents: bigint) => formatScaled(cents, PRICE_SCALE, 2);
/** Milésimas → "12.5". */
export const milliToText = (milli: bigint) => formatScaled(milli, QTY_SCALE);
