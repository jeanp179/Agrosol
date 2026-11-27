import { z } from "zod";

/**
 * Decimales escritos por personas: en Ecuador se usa coma ("0,75") y también punto ("0.75").
 * Se normaliza a punto ANTES de validar, igual en el cliente y en el servidor (mismo esquema).
 * No se aceptan separadores de miles: "1.000,50" o "1,000.50" son inválidos (ambiguos).
 */
export function normalizeDecimal(input: string): string {
  return input.trim().replace(/\s+/g, "").replace(",", ".");
}

function decimalSchema(opts: { maxInt: number; maxDecimals: number; invalid: string; positive: string }) {
  const re = new RegExp(`^\\d{1,${opts.maxInt}}(\\.\\d{1,${opts.maxDecimals}})?$`);
  return z
    .string()
    .transform(normalizeDecimal)
    .pipe(
      z
        .string()
        .regex(re, opts.invalid)
        // Comparar contra 0 es seguro aquí: no se calcula dinero, solo se descarta "0" / "0.00".
        .refine((v) => Number(v) > 0, opts.positive),
    );
}

/** Precio por unidad en USD: hasta 2 decimales. Devuelve el texto normalizado ("0.75"). */
export const priceSchema = decimalSchema({
  maxInt: 8,
  maxDecimals: 2,
  invalid: "Precio inválido: máximo 2 decimales, con coma o punto (ej. 0,55).",
  positive: "El precio debe ser mayor que 0.",
});

/** Cantidad (kg o unidades): hasta 3 decimales. Devuelve el texto normalizado ("12.5"). */
export const quantitySchema = decimalSchema({
  maxInt: 9,
  maxDecimals: 3,
  invalid: "Cantidad inválida: máximo 3 decimales, con coma o punto (ej. 12,5).",
  positive: "La cantidad debe ser mayor que 0.",
});
