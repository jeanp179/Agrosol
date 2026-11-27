import { z } from "zod";

/** Mismo esquema en el cliente (aviso inmediato) y en el servidor (la validación que cuenta). */
export const loginSchema = z.object({
  email: z.email("Escribe un correo válido.").trim(),
  password: z.string().min(6, "La contraseña tiene al menos 6 caracteres."),
});

export type LoginInput = z.infer<typeof loginSchema>;
