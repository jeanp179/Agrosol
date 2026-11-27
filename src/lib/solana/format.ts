/**
 * Formatea un entero en unidades base (bigint) como texto decimal, sin pasar por floats.
 * Ej.: formatUnits(10_000n, 6) → "0.01"; formatUnits(1_500_000_000n, 9) → "1.5".
 * Solo para MOSTRAR. La conversión USD ↔ unidades base para pagos va en lib/orders/money.ts (tarea 12).
 */
export function formatUnits(value: bigint, decimals: number, maxFractionDigits = decimals): string {
  const negative = value < 0n;
  const abs = negative ? -value : value;
  const base = 10n ** BigInt(decimals);
  const whole = abs / base;
  const fraction = (abs % base).toString().padStart(decimals, "0").slice(0, maxFractionDigits).replace(/0+$/, "");
  return `${negative ? "-" : ""}${whole}${fraction ? `.${fraction}` : ""}`;
}
