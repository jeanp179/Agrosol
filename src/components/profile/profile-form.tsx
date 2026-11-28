"use client";

import { useActionState, useId, useLayoutEffect, useState, type FormEvent } from "react";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { updateProfile, type ProfileFormState } from "@/lib/profile/actions";
import { fieldErrors, type FieldErrors } from "@/lib/validation/listing";
import { AZUAY_CANTONS, profileSchema } from "@/lib/validation/profile";

export const selectClass =
  "h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive";

type Props = {
  profile: { display_name: string; org_name: string | null; canton: string | null };
  orgLabel: string;
  orgHint: string;
};

/** Remonta el formulario cuando Next oculta la página con <Activity> (ver ListingForm). */
export function ProfileForm(props: Props) {
  const [key, setKey] = useState(0);
  useLayoutEffect(() => () => setKey((k) => k + 1), []);
  return <ProfileFormInner key={key} {...props} />;
}

export function Field({
  id,
  label,
  error,
  hint,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

/** Opciones de cantón; conserva un valor guardado que no esté en la lista para no perderlo al editar. */
export function CantonOptions({ current }: { current?: string | null }) {
  const extra = current && !(AZUAY_CANTONS as readonly string[]).includes(current) ? [current] : [];
  return (
    <>
      <option value="">Sin especificar</option>
      {[...extra, ...AZUAY_CANTONS].map((c) => (
        <option key={c} value={c}>
          {c}
        </option>
      ))}
    </>
  );
}

function ProfileFormInner({ profile, orgLabel, orgHint }: Props) {
  const [state, formAction, pending] = useActionState<ProfileFormState, FormData>(updateProfile, {});
  const [clientErrors, setClientErrors] = useState<FieldErrors>({});
  const uid = useId();
  const fid = (name: string) => `${uid}-${name}`;

  const initial: Record<string, string> = {
    display_name: profile.display_name,
    org_name: profile.org_name ?? "",
    canton: profile.canton ?? "",
  };
  const val = (k: string) => state.values?.[k] ?? initial[k] ?? "";
  const errors: FieldErrors = { ...state.fieldErrors, ...clientErrors };

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    const fd = new FormData(e.currentTarget);
    const parsed = profileSchema.safeParse({
      display_name: fd.get("display_name") ?? "",
      org_name: fd.get("org_name") ?? "",
      canton: fd.get("canton") ?? "",
    });
    const next = parsed.success ? {} : fieldErrors(parsed.error);
    setClientErrors(next);
    if (Object.keys(next).length) e.preventDefault();
  }

  return (
    <form action={formAction} onSubmit={onSubmit} noValidate className="max-w-xl space-y-5">
      <Field id={fid("display_name")} label="Nombre visible" error={errors.display_name} hint="Así te ven los demás en pedidos y en el catálogo.">
        <Input
          id={fid("display_name")}
          name="display_name"
          autoComplete="name"
          maxLength={80}
          defaultValue={val("display_name")}
          aria-invalid={!!errors.display_name}
        />
      </Field>
      <Field id={fid("org_name")} label={orgLabel} error={errors.org_name} hint={orgHint}>
        <Input
          id={fid("org_name")}
          name="org_name"
          autoComplete="organization"
          maxLength={120}
          defaultValue={val("org_name")}
          aria-invalid={!!errors.org_name}
        />
      </Field>
      <Field id={fid("canton")} label="Cantón (Azuay)" error={errors.canton}>
        <select id={fid("canton")} name="canton" defaultValue={val("canton")} className={selectClass} aria-invalid={!!errors.canton}>
          <CantonOptions current={profile.canton} />
        </select>
      </Field>

      {state.error ? (
        <p role="alert" className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
          {state.error}
        </p>
      ) : null}
      {state.ok ? (
        <p role="status" className="flex items-center gap-2 rounded-md bg-primary/10 p-3 text-sm text-primary">
          <CheckCircle2 className="size-4" aria-hidden />
          Perfil actualizado.
        </p>
      ) : null}

      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Guardando…" : "Guardar cambios"}
      </Button>
    </form>
  );
}
