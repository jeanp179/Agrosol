import { z } from "zod";

/**
 * Esquemas de cosechas, compartidos por el formulario (cliente) y las Server Actions (servidor).
 * Precio y cantidad viajan como TEXTO decimal (sin floats) y Postgres los guarda como numeric.
 */
export const MAX_PHOTO_BYTES = 4 * 1024 * 1024;
export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

const todayISO = () => new Date().toISOString().slice(0, 10);

const price = z
  .string()
  .trim()
  .regex(/^\d{1,8}(\.\d{1,2})?$/, "Precio inválido: usa números con máximo 2 decimales (ej. 0.55).")
  .refine((v) => Number(v) > 0, "El precio debe ser mayor que 0.");

const quantity = z
  .string()
  .trim()
  .regex(/^\d{1,9}(\.\d{1,3})?$/, "Cantidad inválida: máximo 3 decimales (ej. 20 o 12.5).")
  .refine((v) => Number(v) > 0, "La cantidad debe ser mayor que 0.");

const harvestDate = z.iso
  .date("Fecha de cosecha inválida.")
  .refine((d) => d <= todayISO(), "La fecha de cosecha no puede ser futura.");

const availableUntil = z.union([z.literal(""), z.iso.date("Fecha inválida.")]);

const datesInOrder = (d: { harvest_date: string; available_until: string }) =>
  !d.available_until || d.available_until >= d.harvest_date;
const datesMessage = { path: ["available_until"], message: "Debe ser igual o posterior a la fecha de cosecha." };

export const createListingSchema = z
  .object({
    product_id: z.uuid("Elige un producto."),
    price_per_unit: price,
    qty_available: quantity,
    harvest_date: harvestDate,
    available_until: availableUntil,
  })
  .refine(datesInOrder, datesMessage);

export const updateListingSchema = z
  .object({
    price_per_unit: price,
    qty_available: quantity,
    harvest_date: harvestDate,
    available_until: availableUntil,
    status: z.enum(["active", "paused"], "Estado inválido."),
  })
  .refine(datesInOrder, datesMessage);

/** Valida la foto (opcional). Devuelve un mensaje de error o null. */
export function photoError(file: File | null): string | null {
  if (!file || file.size === 0) return null;
  if (!PHOTO_TYPES.includes(file.type as (typeof PHOTO_TYPES)[number])) return "La foto debe ser JPG, PNG o WebP.";
  if (file.size > MAX_PHOTO_BYTES) return "La foto pesa más de 4 MB.";
  return null;
}

export type FieldErrors = Partial<Record<string, string>>;

/** Primer mensaje de error por campo, para mostrar debajo de cada input. */
export function fieldErrors(error: z.ZodError): FieldErrors {
  const out: FieldErrors = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    out[key] ??= issue.message;
  }
  return out;
}
