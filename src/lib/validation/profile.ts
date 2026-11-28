import { z } from "zod";
import { loginSchema } from "@/lib/validation/auth";

/** Los 15 cantones de la provincia del Azuay. Vacío = sin especificar. */
export const AZUAY_CANTONS = [
  "Camilo Ponce Enríquez",
  "Chordeleg",
  "Cuenca",
  "El Pan",
  "Girón",
  "Guachapala",
  "Gualaceo",
  "Nabón",
  "Oña",
  "Paute",
  "Pucará",
  "San Fernando",
  "Santa Isabel",
  "Sevilla de Oro",
  "Sígsig",
] as const;

export const ROLE_LABEL = { producer: "Productor", buyer: "Comprador" } as const;

const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .transform((v) => (v === "" ? null : v));

/**
 * Campos que el usuario puede editar de su perfil. Coinciden con el GRANT por columnas de
 * profiles (display_name, org_name, canton) y con los CHECK de la tabla. El rol no se edita.
 */
export const profileSchema = z.object({
  display_name: z.string().trim().min(1, "Escribe tu nombre.").max(80, "Máximo 80 caracteres."),
  org_name: optionalText(120, "Máximo 120 caracteres."),
  canton: z
    .string()
    .trim()
    .refine((v) => v === "" || (AZUAY_CANTONS as readonly string[]).includes(v), "Elige un cantón de la lista.")
    .transform((v) => (v === "" ? null : v)),
});

export type ProfileInput = z.infer<typeof profileSchema>;

/** Registro: rol + datos del perfil + credenciales. Mismo esquema en cliente y servidor. */
export const signupSchema = profileSchema.extend({
  role: z.enum(["producer", "buyer"], { error: "Elige si eres productor o comprador." }),
  email: loginSchema.shape.email,
  password: z.string().min(8, "La contraseña debe tener al menos 8 caracteres.").max(72, "Máximo 72 caracteres."),
});

export type SignupInput = z.infer<typeof signupSchema>;
