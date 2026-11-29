"use client";

import { useActionState, useId, useLayoutEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { Building2, Camera, CheckCircle2, ChevronDown, Mail, MapPin, ShieldCheck, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { updateProfile, type ProfileFormState } from "@/lib/profile/actions";
import { fieldErrors, type FieldErrors } from "@/lib/validation/listing";
import { AZUAY_CANTONS, profileSchema } from "@/lib/validation/profile";

export const selectClass =
  "h-10 w-full rounded-xl border border-input bg-background px-3.5 text-sm shadow-xs outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive";

type Props = {
  profile: {
    display_name: string;
    org_name: string | null;
    canton: string | null;
    avatar_url?: string | null;
  };
  email?: string;
  roleLabel?: string;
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
      <Label htmlFor={id} className="text-sm font-medium">
        {label}
      </Label>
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

function ProfileFormInner({ profile, email, roleLabel, orgLabel, orgHint }: Props) {
  const [state, formAction, pending] = useActionState<ProfileFormState, FormData>(updateProfile, {});
  const [clientErrors, setClientErrors] = useState<FieldErrors>({});
  const [avatarPreview, setAvatarPreview] = useState<string | null>(profile.avatar_url ?? null);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [previewName, setPreviewName] = useState(profile.display_name);
  const [previewOrg, setPreviewOrg] = useState(profile.org_name ?? "");
  const [previewCanton, setPreviewCanton] = useState(profile.canton ?? "");

  const fileInputRef = useRef<HTMLInputElement>(null);
  const uid = useId();
  const fid = (name: string) => `${uid}-${name}`;

  const initial: Record<string, string> = {
    display_name: profile.display_name,
    org_name: profile.org_name ?? "",
    canton: profile.canton ?? "",
  };
  const val = (k: string) => state.values?.[k] ?? initial[k] ?? "";
  const errors: FieldErrors = { ...state.fieldErrors, ...clientErrors };

  function handleAvatarChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    setAvatarError(null);
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setAvatarError("Por favor selecciona una imagen (JPG, PNG o WebP).");
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      setAvatarError("La imagen no debe superar los 3 MB.");
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    setAvatarPreview(objectUrl);
  }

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

  const initials = (previewName || "AG")
    .split(" ")
    .slice(0, 2)
    .map((n) => n[0])
    .join("")
    .toUpperCase();

  return (
    <form
      action={formAction}
      onSubmit={onSubmit}
      noValidate
      className="grid gap-6 lg:grid-cols-[320px_1fr] lg:items-start"
    >
      {/* COLUMNA IZQUIERDA: Tarjeta visual de perfil + Foto */}
      <aside className="flex flex-col items-center rounded-2xl border bg-card p-6 text-center shadow-float">
        <div className="relative group">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="relative flex size-28 items-center justify-center overflow-hidden rounded-full border-4 border-background bg-secondary text-2xl font-medium text-primary shadow-md transition-transform duration-200 hover:scale-[1.03] focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring"
            aria-label="Cambiar foto de perfil"
          >
            {avatarPreview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={avatarPreview}
                alt={previewName || "Foto de perfil"}
                className="size-full object-cover"
              />
            ) : (
              <span>{initials}</span>
            )}

            <span className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 transition-opacity group-hover:opacity-100">
              <Camera className="size-6 text-white" aria-hidden />
            </span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="absolute bottom-0 right-0 flex size-9 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm transition-transform hover:scale-105"
            title="Subir foto"
          >
            <Camera className="size-4" aria-hidden />
          </button>

          <input
            ref={fileInputRef}
            type="file"
            name="avatar"
            accept="image/png,image/jpeg,image/webp"
            onChange={handleAvatarChange}
            className="hidden"
          />
        </div>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="mt-3 text-xs font-medium text-primary hover:underline"
        >
          {avatarPreview ? "Cambiar foto de perfil" : "Subir foto de perfil"}
        </button>

        {avatarError && (
          <p className="mt-1.5 text-xs text-destructive">{avatarError}</p>
        )}

        <div className="mt-5 w-full space-y-1 border-t pt-5">
          <h2 className="text-lg font-medium tracking-tight text-foreground">
            {previewName || "Tu nombre"}
          </h2>
          {previewOrg && (
            <p className="flex items-center justify-center gap-1.5 text-sm text-muted-foreground">
              <Building2 className="size-3.5 shrink-0" aria-hidden />
              <span>{previewOrg}</span>
            </p>
          )}
          {previewCanton && (
            <p className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
              <MapPin className="size-3.5 shrink-0" aria-hidden />
              <span>{previewCanton}, Azuay</span>
            </p>
          )}
        </div>

        {(email || roleLabel) && (
          <div className="mt-5 w-full space-y-2.5 rounded-xl bg-muted/50 p-3.5 text-left text-xs">
            {roleLabel && (
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-muted-foreground">
                  <ShieldCheck className="size-3.5 text-primary" aria-hidden />
                  Tipo de cuenta
                </span>
                <span className="rounded-full bg-[#cdedb3]/60 px-2.5 py-0.5 font-medium text-foreground">
                  {roleLabel}
                </span>
              </div>
            )}
            {email && (
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-muted-foreground shrink-0">
                  <Mail className="size-3.5" aria-hidden />
                  Correo
                </span>
                <span className="truncate font-medium text-foreground" title={email}>
                  {email}
                </span>
              </div>
            )}
          </div>
        )}
      </aside>

      {/* COLUMNA DERECHA: Tarjeta con el formulario de edición */}
      <div className="rounded-2xl border bg-card p-6 shadow-float md:p-8">
        <div className="mb-6 flex items-center gap-2.5 border-b pb-4">
          <div className="flex size-9 items-center justify-center rounded-xl bg-secondary text-primary">
            <User className="size-4" aria-hidden />
          </div>
          <div>
            <h3 className="text-base font-medium">Información pública</h3>
            <p className="text-xs text-muted-foreground">
              Estos datos aparecen en tus pedidos y conversaciones dentro de AgroSOL.
            </p>
          </div>
        </div>

        <div className="space-y-5">
          <Field
            id={fid("display_name")}
            label="Nombre visible"
            error={errors.display_name}
            hint="Así te ven los demás en pedidos y en el catálogo."
          >
            <Input
              id={fid("display_name")}
              name="display_name"
              autoComplete="name"
              maxLength={80}
              defaultValue={val("display_name")}
              onChange={(e) => setPreviewName(e.target.value)}
              aria-invalid={!!errors.display_name}
              className="h-10 rounded-xl"
            />
          </Field>

          <Field id={fid("org_name")} label={orgLabel} error={errors.org_name} hint={orgHint}>
            <Input
              id={fid("org_name")}
              name="org_name"
              autoComplete="organization"
              maxLength={120}
              defaultValue={val("org_name")}
              onChange={(e) => setPreviewOrg(e.target.value)}
              aria-invalid={!!errors.org_name}
              className="h-10 rounded-xl"
            />
          </Field>

          <Field id={fid("canton")} label="Cantón (Azuay)" error={errors.canton}>
            <div className="relative">
              <select
                id={fid("canton")}
                name="canton"
                defaultValue={val("canton")}
                onChange={(e) => setPreviewCanton(e.target.value)}
                className={`${selectClass} appearance-none pr-10`}
                aria-invalid={!!errors.canton}
              >
                <CantonOptions current={profile.canton} />
              </select>
              <ChevronDown
                className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
            </div>
          </Field>

          {state.error ? (
            <p role="alert" className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">
              {state.error}
            </p>
          ) : null}
          {state.ok ? (
            <p role="status" className="flex items-center gap-2 rounded-xl bg-primary/10 p-3 text-sm text-primary">
              <CheckCircle2 className="size-4" aria-hidden />
              Perfil actualizado.
            </p>
          ) : null}

          <div className="flex justify-end pt-2">
            <Button type="submit" size="lg" disabled={pending} className="w-full sm:w-auto">
              {pending ? "Guardando…" : "Guardar cambios"}
            </Button>
          </div>
        </div>
      </div>
    </form>
  );
}
