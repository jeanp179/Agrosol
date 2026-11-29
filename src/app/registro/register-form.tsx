"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useActionState, useId, useState, type FormEvent } from "react";
import { ChevronDown, MailCheck, ShoppingBasket, Sprout } from "lucide-react";
import { CantonOptions, Field, selectClass } from "@/components/profile/profile-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { fieldErrors, type FieldErrors } from "@/lib/validation/listing";
import { signupSchema } from "@/lib/validation/profile";
import { cn } from "@/lib/utils";
import { signup, type SignupState } from "./actions";

const ROLES = [
  { value: "producer", title: "Soy productor", text: "Publico mis cosechas", icon: Sprout },
  { value: "buyer", title: "Soy comprador", text: "Compro para mi negocio", icon: ShoppingBasket },
] as const;

const ORG_LABEL = { producer: "Finca o asociación (opcional)", buyer: "Negocio (opcional)" } as const;

/** Lee ?rol= y ?error= de la URL: va dentro de <Suspense> en la página. */
export function RegisterForm() {
  const params = useSearchParams();
  const rol = params.get("rol");
  const initialRole = rol === "productor" ? "producer" : rol === "comprador" ? "buyer" : "";
  const linkError = params.get("error") === "enlace";
  return <RegisterFormInner initialRole={initialRole} linkError={linkError} />;
}

function RegisterFormInner({ initialRole, linkError }: { initialRole: "" | "producer" | "buyer"; linkError: boolean }) {
  const [state, formAction, pending] = useActionState<SignupState, FormData>(signup, {});
  const [clientErrors, setClientErrors] = useState<FieldErrors>({});
  const [role, setRole] = useState<"" | "producer" | "buyer">(
    (state.values?.role as "producer" | "buyer" | undefined) ?? initialRole,
  );
  const uid = useId();
  const fid = (name: string) => `${uid}-${name}`;
  const val = (k: string) => state.values?.[k] ?? "";
  const errors: FieldErrors = { ...state.fieldErrors, ...clientErrors };

  if (state.checkEmail) {
    return (
      <div role="status" className="space-y-4">
        <MailCheck className="size-8 text-primary" aria-hidden />
        <p className="text-base leading-relaxed">
          Te enviamos un enlace a <strong className="break-all">{state.checkEmail}</strong>. Ábrelo en este mismo
          navegador para activar tu cuenta.
        </p>
        <p className="text-sm text-muted-foreground">
          ¿Ya tenías cuenta con ese correo?{" "}
          <Link href="/login" className="font-medium text-primary underline-offset-4 hover:underline">
            Inicia sesión
          </Link>
          .
        </p>
      </div>
    );
  }

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    const fd = new FormData(e.currentTarget);
    const data = Object.fromEntries([...fd.entries()].map(([k, v]) => [k, typeof v === "string" ? v : ""]));
    const parsed = signupSchema.safeParse(data);
    const next = parsed.success ? {} : fieldErrors(parsed.error);
    setClientErrors(next);
    if (Object.keys(next).length) e.preventDefault();
  }

  return (
    <form action={formAction} onSubmit={onSubmit} noValidate className="space-y-5">
      {linkError ? (
        <p role="alert" className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
          El enlace de confirmación no es válido o ya expiró. Intenta iniciar sesión o regístrate de nuevo.
        </p>
      ) : null}

      <fieldset className="space-y-2">
        <legend className="mb-2 text-sm font-medium">Tipo de cuenta</legend>
        <div className="grid grid-cols-2 gap-3">
          {ROLES.map(({ value, title, text, icon: Icon }) => (
            <label
              key={value}
              className={cn(
                "flex cursor-pointer flex-col gap-1 rounded-xl border p-3 text-sm transition-colors has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50",
                role === value ? "border-primary bg-primary/5" : "hover:bg-muted/50",
              )}
            >
              <input
                type="radio"
                name="role"
                value={value}
                checked={role === value}
                onChange={() => setRole(value)}
                className="sr-only"
              />
              <Icon className="size-5 text-primary" aria-hidden />
              <span className="font-medium">{title}</span>
              <span className="text-xs text-muted-foreground">{text}</span>
            </label>
          ))}
        </div>
        {errors.role ? <p className="text-sm text-destructive">{errors.role}</p> : null}
      </fieldset>

      <Field id={fid("display_name")} label="Nombre visible" error={errors.display_name} hint="Así te verán en pedidos y en el catálogo.">
        <Input id={fid("display_name")} name="display_name" autoComplete="name" maxLength={80} defaultValue={val("display_name")} aria-invalid={!!errors.display_name} />
      </Field>
      <Field id={fid("org_name")} label={role ? ORG_LABEL[role] : "Finca, asociación o negocio (opcional)"} error={errors.org_name}>
        <Input id={fid("org_name")} name="org_name" autoComplete="organization" maxLength={120} defaultValue={val("org_name")} aria-invalid={!!errors.org_name} />
      </Field>

      {/* 👇 AQUÍ SE CAMBIÓ LA FLECHITA DEL CANTÓN */}
      <Field id={fid("canton")} label="Cantón (Azuay)" error={errors.canton}>
        <div className="relative">
          <select
            id={fid("canton")}
            name="canton"
            defaultValue={val("canton")}
            className={`${selectClass} appearance-none pr-10`}
            aria-invalid={Boolean(errors.canton)}
          >
            <CantonOptions />
          </select>
          <ChevronDown
            className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
        </div>
      </Field>

      <Field id={fid("email")} label="Correo" error={errors.email}>
        <Input id={fid("email")} name="email" type="email" autoComplete="email" defaultValue={val("email")} aria-invalid={!!errors.email} />
      </Field>
      <Field id={fid("password")} label="Contraseña" error={errors.password} hint="Mínimo 8 caracteres.">
        <Input id={fid("password")} name="password" type="password" autoComplete="new-password" aria-invalid={!!errors.password} />
      </Field>

      {state.error ? (
        <p role="alert" className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
          {state.error}
        </p>
      ) : null}

      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending ? "Creando cuenta…" : "Crear cuenta"}
      </Button>
      <p className="text-center text-sm text-muted-foreground">
        ¿Ya tienes cuenta?{" "}
        <Link href="/login" className="font-medium text-primary underline-offset-4 hover:underline">
          Inicia sesión
        </Link>
      </p>
    </form>
  );
}
